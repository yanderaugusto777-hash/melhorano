import { addMonthsClamped, computeNextDueDate } from "@/domain/finance";
import { supabase } from "@/lib/supabase/client";

export type CommitmentDirection = "income" | "expense";
export type CommitmentType = "recurring" | "debt" | "one_time";
export type CommitmentFrequency = "monthly" | "weekly" | "yearly" | "one_time";

export interface CommitmentRecord {
  id: string;
  workspace_id: string;
  description: string;
  direction: CommitmentDirection;
  commitment_type: CommitmentType;
  frequency: CommitmentFrequency;
  amount_cents: number;
  total_amount_cents: number | null;
  due_day: number;
  account_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CommitmentOccurrenceRecord {
  id: string;
  workspace_id: string;
  commitment_id: string;
  installment_number: number | null;
  due_date: string;
  amount_cents: number;
  status: "pending" | "paid" | "canceled";
  paid_at: string | null;
  transaction_id: string | null;
}

export interface CardInstallmentPlanView {
  id: string;
  description: string;
  total_amount_cents: number;
  total_installments: number;
  paid_count: number;
  pending_count: number;
  remaining_cents: number;
  next_due_date: string | null;
  installment_amount_cents: number;
}

export async function fetchCommitmentsData(workspaceId: string, serverTodayISO?: string) {
  const [commRes, occRes, plansRes, instRes] = await Promise.all([
    supabase
      .from("commitments")
      .select("id, workspace_id, description, direction, commitment_type, frequency, amount_cents, total_amount_cents, due_day, account_id, is_active, created_at, updated_at")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false }),
    supabase
      .from("commitment_occurrences")
      .select("id, workspace_id, commitment_id, installment_number, due_date, amount_cents, status, paid_at, transaction_id")
      .eq("workspace_id", workspaceId)
      .order("due_date", { ascending: true }),
    supabase
      .from("installment_plans")
      .select("id, description, total_amount_cents, total_installments")
      .eq("workspace_id", workspaceId)
      .order("purchase_date", { ascending: false }),
    supabase
      .from("installments")
      .select("plan_id, amount_cents, due_date, status")
      .eq("workspace_id", workspaceId)
      .order("due_date", { ascending: true }),
  ]);

  if (commRes.error) throw commRes.error;
  if (occRes.error) throw occRes.error;
  if (plansRes.error) throw plansRes.error;
  if (instRes.error) throw instRes.error;

  const commitments = (commRes.data ?? []) as CommitmentRecord[];
  let occurrences = (occRes.data ?? []) as CommitmentOccurrenceRecord[];

  // Garantir ocorrências recorrentes até o mês atual sem depender de pagamento anterior
  const todayISO = serverTodayISO || new Date().toISOString().slice(0, 10);
  const currentMonthEnd = `${todayISO.slice(0, 7)}-31`;
  const missingRows: Array<{
    workspace_id: string;
    commitment_id: string;
    due_date: string;
    amount_cents: number;
    status: "pending";
  }> = [];

  for (const comm of commitments) {
    if (!comm.is_active || comm.commitment_type !== "recurring" || comm.frequency === "one_time") continue;
    const commOccs = occurrences.filter((o) => o.commitment_id === comm.id);
    if (commOccs.length === 0) continue;

    let cursor = commOccs[commOccs.length - 1]!.due_date;
    let guard = 0;
    while (guard < 12) {
      guard += 1;
      const nextDue = computeNextDueDate(cursor, comm.frequency, comm.due_day);
      if (!nextDue || nextDue > currentMonthEnd) break;
      if (!commOccs.some((o) => o.due_date === nextDue)) {
        missingRows.push({
          workspace_id: workspaceId,
          commitment_id: comm.id,
          due_date: nextDue,
          amount_cents: comm.amount_cents,
          status: "pending",
        });
      }
      cursor = nextDue;
    }
  }

  if (missingRows.length > 0) {
    await supabase
      .from("commitment_occurrences")
      .upsert(missingRows, { onConflict: "commitment_id,due_date", ignoreDuplicates: true });
    const refreshed = await supabase
      .from("commitment_occurrences")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("due_date", { ascending: true });
    if (!refreshed.error && refreshed.data) {
      occurrences = refreshed.data as CommitmentOccurrenceRecord[];
    }
  }
  const plans = plansRes.data ?? [];
  const installments = instRes.data ?? [];

  const instByPlan = new Map<string, typeof installments>();
  for (const inst of installments) {
    const list = instByPlan.get(inst.plan_id) ?? [];
    list.push(inst);
    instByPlan.set(inst.plan_id, list);
  }

  const cardPlans: CardInstallmentPlanView[] = plans.map((p) => {
    const list = instByPlan.get(p.id) ?? [];
    const paid = list.filter((i) => i.status === "paid");
    const pending = list.filter((i) => i.status === "pending");
    return {
      id: p.id,
      description: p.description,
      total_amount_cents: p.total_amount_cents,
      total_installments: p.total_installments,
      paid_count: paid.length,
      pending_count: pending.length,
      remaining_cents: pending.reduce((acc, i) => acc + i.amount_cents, 0),
      next_due_date: pending[0]?.due_date ?? null,
      installment_amount_cents: pending[0]?.amount_cents ?? list[0]?.amount_cents ?? 0,
    };
  });

  return {
    commitments,
    occurrences,
    cardPlans,
    pendingCardInstallments: installments.filter((i) => i.status === "pending"),
  };
}

export async function createCommitment(input: {
  workspace_id: string;
  description: string;
  direction?: CommitmentDirection;
  commitment_type: CommitmentType;
  frequency: CommitmentFrequency;
  amount_cents: number;
  total_amount_cents?: number | null;
  first_due_date: string;
  total_installments?: number;
  account_id?: string | null;
}) {
  const dueDay = Number(input.first_due_date.split("-")[2]) || 1;
  const { data: comm, error } = await supabase
    .from("commitments")
    .insert({
      workspace_id: input.workspace_id,
      description: input.description.trim(),
      direction: input.direction ?? "expense",
      commitment_type: input.commitment_type,
      frequency: input.frequency,
      amount_cents: input.amount_cents,
      total_amount_cents: input.total_amount_cents ?? null,
      due_day: dueDay,
      account_id: input.account_id || null,
      is_active: true,
    })
    .select()
    .single();

  if (error) throw error;

  const count = input.commitment_type === "debt" && input.total_installments ? Math.max(1, input.total_installments) : 1;
  const rows: Array<{
    workspace_id: string;
    commitment_id: string;
    installment_number: number | null;
    due_date: string;
    amount_cents: number;
    status: "pending";
  }> = [];

  for (let i = 0; i < count; i++) {
    const dueDate = i === 0 ? input.first_due_date : addMonthsClamped(input.first_due_date, i, dueDay);
    rows.push({
      workspace_id: input.workspace_id,
      commitment_id: comm.id,
      installment_number: count > 1 ? i + 1 : null,
      due_date: dueDate,
      amount_cents: input.amount_cents,
      status: "pending",
    });
  }

  const { error: occErr } = await supabase.from("commitment_occurrences").insert(rows);
  if (occErr) throw occErr;

  return comm as CommitmentRecord;
}

export async function generateNextOccurrenceIfNeeded(
  workspaceId: string,
  commitment: CommitmentRecord,
  lastDueDateISO: string
) {
  if (!commitment.is_active || commitment.frequency === "one_time") return;
  const nextDue = computeNextDueDate(lastDueDateISO, commitment.frequency, commitment.due_day);
  if (!nextDue) return;

  await supabase.from("commitment_occurrences").upsert(
    {
      workspace_id: workspaceId,
      commitment_id: commitment.id,
      due_date: nextDue,
      amount_cents: commitment.amount_cents,
      status: "pending",
    },
    { onConflict: "commitment_id,due_date", ignoreDuplicates: true }
  );
}

export async function cancelCommitment(id: string) {
  const { error } = await supabase.from("commitments").update({ is_active: false }).eq("id", id);
  if (error) throw error;
  await supabase
    .from("commitment_occurrences")
    .update({ status: "canceled" })
    .eq("commitment_id", id)
    .eq("status", "pending");
}

export async function confirmCommitmentOccurrence(input: {
  occurrence_id: string;
  account_id?: string | null;
  amount_cents?: number | null;
}) {
  const { data, error } = await supabase.rpc("confirm_commitment_occurrence", {
    p_occurrence_id: input.occurrence_id,
    p_account_id: input.account_id || null,
    p_amount_cents: input.amount_cents ?? null,
  });
  if (error) throw error;
  return data as string;
}

export async function updateCommitment(
  id: string,
  input: {
    description: string;
    amount_cents: number;
    frequency: CommitmentFrequency;
    due_day: number;
    account_id?: string | null;
  }
) {
  const { data, error } = await supabase
    .from("commitments")
    .update({
      description: input.description.trim(),
      amount_cents: input.amount_cents,
      frequency: input.frequency,
      due_day: input.due_day,
      account_id: input.account_id || null,
    })
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}
