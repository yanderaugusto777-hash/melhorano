import { supabase } from "@/lib/supabase/client";
import { addMonthsClamped, computeFirstCardDueDate, splitInstallments } from "@/domain/finance";

export interface CreditCardRecord {
  id: string;
  workspace_id: string;
  payment_account_id: string | null;
  name: string;
  credit_limit_cents: number;
  closing_day: number;
  due_day: number;
  is_active: boolean;
}

export interface InstallmentPlanRecord {
  id: string;
  workspace_id: string;
  credit_card_id: string | null;
  description: string;
  total_amount_cents: number;
  total_installments: number;
  purchase_date: string;
  first_due_date: string;
}

export interface InstallmentRecord {
  id: string;
  workspace_id: string;
  plan_id: string;
  installment_number: number;
  amount_cents: number;
  due_date: string;
  status: "pending" | "paid" | "canceled";
  paid_at: string | null;
}

export interface CardStatementSummary {
  cardId: string;
  yearMonth: string; // YYYY-MM
  totalCents: number;
  pendingCents: number;
  paidCents: number;
  status: "paid" | "overdue" | "open";
  installmentIds: string[];
}

export interface CardWithSummary extends CreditCardRecord {
  used_limit_cents: number;
  available_limit_cents: number;
  statements: CardStatementSummary[];
}

export async function fetchCardsWithSummary(workspaceId: string): Promise<{
  cards: CardWithSummary[];
  plans: InstallmentPlanRecord[];
  installments: InstallmentRecord[];
}> {
  const [cardsRes, plansRes, instRes] = await Promise.all([
    supabase
      .from("credit_cards")
      .select("id, workspace_id, payment_account_id, name, credit_limit_cents, closing_day, due_day, is_active")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true }),
    supabase
      .from("installment_plans")
      .select("id, workspace_id, credit_card_id, description, total_amount_cents, total_installments, purchase_date, first_due_date")
      .eq("workspace_id", workspaceId)
      .order("purchase_date", { ascending: false }),
    supabase
      .from("installments")
      .select("id, workspace_id, plan_id, installment_number, amount_cents, due_date, status, paid_at")
      .eq("workspace_id", workspaceId)
      .order("due_date", { ascending: true }),
  ]);

  if (cardsRes.error) throw cardsRes.error;
  if (plansRes.error) throw plansRes.error;
  if (instRes.error) throw instRes.error;

  const rawCards = (cardsRes.data ?? []) as CreditCardRecord[];
  const plans = (plansRes.data ?? []) as InstallmentPlanRecord[];
  const installments = (instRes.data ?? []) as InstallmentRecord[];

  const planToCard = new Map<string, string>();
  for (const p of plans) {
    if (p.credit_card_id) planToCard.set(p.id, p.credit_card_id);
  }

  const todayISO = new Date().toISOString().slice(0, 10);

  const cards: CardWithSummary[] = rawCards.map((card) => {
    const cardInstallments = installments.filter((i) => planToCard.get(i.plan_id) === card.id && i.status !== "canceled");
    const usedLimitCents = cardInstallments
      .filter((i) => i.status === "pending")
      .reduce((acc, i) => acc + i.amount_cents, 0);

    const byMonth = new Map<string, CardStatementSummary>();
    for (const inst of cardInstallments) {
      const ym = inst.due_date.slice(0, 7);
      const st = byMonth.get(ym) ?? {
        cardId: card.id,
        yearMonth: ym,
        totalCents: 0,
        pendingCents: 0,
        paidCents: 0,
        status: "open",
        installmentIds: [],
      };
      st.totalCents += inst.amount_cents;
      if (inst.status === "pending") {
        st.pendingCents += inst.amount_cents;
        st.installmentIds.push(inst.id);
        if (inst.due_date < todayISO) st.status = "overdue";
      } else if (inst.status === "paid") {
        st.paidCents += inst.amount_cents;
      }
      byMonth.set(ym, st);
    }

    const statements = Array.from(byMonth.values())
      .map((st) => ({
        ...st,
        status: st.pendingCents === 0 && st.totalCents > 0 ? ("paid" as const) : st.status,
      }))
      .sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));

    return {
      ...card,
      used_limit_cents: usedLimitCents,
      available_limit_cents: card.credit_limit_cents - usedLimitCents,
      statements,
    };
  });

  return { cards, plans, installments };
}

export async function createCard(input: {
  workspace_id: string;
  name: string;
  credit_limit_cents: number;
  closing_day: number;
  due_day: number;
  payment_account_id?: string | null;
}) {
  const { data, error } = await supabase.from("credit_cards").insert({ ...input, is_active: true }).select().single();
  if (error) throw error;
  return data as CreditCardRecord;
}

export async function updateCard(
  id: string,
  input: {
    name?: string;
    credit_limit_cents?: number;
    closing_day?: number;
    due_day?: number;
    is_active?: boolean;
  }
) {
  const { data, error } = await supabase.from("credit_cards").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as CreditCardRecord;
}

export async function createInstallmentPurchase(input: {
  workspace_id: string;
  credit_card_id: string;
  created_by: string;
  description: string;
  total_amount_cents: number;
  total_installments: number;
  purchase_date: string;
  closing_day: number;
  due_day: number;
  idempotency_key: string;
}) {
  const firstDueDate = computeFirstCardDueDate(input.purchase_date, input.closing_day, input.due_day);
  const parts = splitInstallments(input.total_amount_cents, input.total_installments);

  const { data: plan, error: planError } = await supabase
    .from("installment_plans")
    .insert({
      workspace_id: input.workspace_id,
      credit_card_id: input.credit_card_id,
      created_by: input.created_by,
      description: input.description,
      total_amount_cents: input.total_amount_cents,
      total_installments: input.total_installments,
      purchase_date: input.purchase_date,
      first_due_date: firstDueDate,
      idempotency_key: input.idempotency_key,
    })
    .select()
    .single();

  if (planError) throw planError;

  const rows = parts.map((amountCents, idx) => ({
    workspace_id: input.workspace_id,
    plan_id: plan.id,
    installment_number: idx + 1,
    amount_cents: amountCents,
    due_date: addMonthsClamped(firstDueDate, idx, input.due_day),
    status: "pending" as const,
  }));

  const { error: instError } = await supabase.from("installments").insert(rows);
  if (instError) throw instError;

  return plan as InstallmentPlanRecord;
}

export async function payCardStatement(input: {
  workspace_id: string;
  created_by: string;
  credit_card_id: string;
  card_name: string;
  account_id: string;
  year_month: string;
  amount_cents: number;
  installment_ids: string[];
  payment_date: string;
}) {
  if (input.installment_ids.length === 0 || input.amount_cents <= 0) {
    throw new Error("Nenhuma parcela pendente para pagar nesta fatura.");
  }

  const { error } = await supabase.rpc("pay_card_statement", {
    p_workspace_id: input.workspace_id,
    p_credit_card_id: input.credit_card_id,
    p_account_id: input.account_id,
    p_year_month: input.year_month,
    p_payment_date: input.payment_date,
  });

  if (error) throw error;
}
