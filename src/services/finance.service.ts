import { supabase } from "@/lib/supabase/client";
import {
  calculateLast7DaysWindow,
  calculateMonthlyPlanningSummary,
  calculateMonthlySummary,
  type GeneralBalanceBreakdown,
  type Last7DaysSummary,
  type MonthlyPlanningSummary,
  type MonthlySummary,
} from "@/domain/finance";

export interface AccountRecord {
  id: string;
  workspace_id: string;
  name: string;
  type: "checking" | "savings" | "wallet" | "investment" | "other";
  institution: string | null;
  initial_balance_cents: number;
  is_active: boolean;
}

export interface TransactionRecord {
  id: string;
  workspace_id: string;
  account_id: string | null;
  category_id: string | null;
  kind: "income" | "expense";
  description: string;
  amount_cents: number;
  competence_date: string;
  due_date: string | null;
  paid_at: string | null;
  status: "pending" | "paid" | "overdue" | "canceled";
  notes: string | null;
}

export interface GoalRecord {
  id: string;
  workspace_id: string;
  name: string;
  category: string | null;
  target_cents: number;
  current_cents: number;
  deadline: string | null;
}

export interface DashboardSnapshot {
  accounts: AccountRecord[];
  transactions: TransactionRecord[];
  upcomingPayments: TransactionRecord[];
  goals: GoalRecord[];
  summary: MonthlySummary;
  totalBalanceCents: number;
  balanceBreakdown: GeneralBalanceBreakdown;
  last7Days: Last7DaysSummary;
  planningSummary: MonthlyPlanningSummary;
}

function monthRange(year: number, monthIndex0: number): { start: string; end: string } {
  const m = String(monthIndex0 + 1).padStart(2, "0");
  const lastDay = new Date(year, monthIndex0 + 1, 0).getDate();
  return {
    start: `${year}-${m}-01`,
    end: `${year}-${m}-${String(lastDay).padStart(2, "0")}`,
  };
}

export async function fetchDashboardSnapshot(
  workspaceId: string,
  year: number,
  monthIndex0: number
): Promise<DashboardSnapshot> {
  const { start, end } = monthRange(year, monthIndex0);

  const now = new Date();
  const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const sevenDaysStart = `${sevenDaysAgo.getFullYear()}-${String(sevenDaysAgo.getMonth() + 1).padStart(2, "0")}-${String(sevenDaysAgo.getDate()).padStart(2, "0")}`;
  const sevenDaysEnd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const [accountsRes, txRes, balanceRes, last7Res, upcomingRes, goalsRes, planningRes] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, workspace_id, name, type, institution, initial_balance_cents, is_active")
      .eq("workspace_id", workspaceId)
      .eq("is_active", true),
    supabase
      .from("transactions")
      .select("id, workspace_id, account_id, category_id, kind, description, amount_cents, competence_date, due_date, paid_at, status, notes")
      .eq("workspace_id", workspaceId)
      .gte("competence_date", start)
      .lte("competence_date", end)
      .order("competence_date", { ascending: false }),
    supabase.rpc("get_workspace_balance_breakdown", { p_workspace_id: workspaceId }),
    supabase
      .from("transactions")
      .select("kind, amount_cents, status, competence_date")
      .eq("workspace_id", workspaceId)
      .gte("competence_date", sevenDaysStart)
      .lte("competence_date", sevenDaysEnd),
    supabase
      .from("transactions")
      .select("id, workspace_id, account_id, category_id, kind, description, amount_cents, competence_date, due_date, paid_at, status, notes")
      .eq("workspace_id", workspaceId)
      .eq("kind", "expense")
      .eq("status", "pending")
      .order("due_date", { ascending: true })
      .limit(5),
    supabase
      .from("goals")
      .select("id, workspace_id, name, category, target_cents, current_cents, deadline")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true }),
    supabase
      .from("commitment_occurrences")
      .select("amount_cents, status, commitment:commitments(direction)")
      .eq("workspace_id", workspaceId)
      .gte("due_date", start)
      .lte("due_date", end),
  ]);

  if (accountsRes.error) throw accountsRes.error;
  if (txRes.error) throw txRes.error;
  if (balanceRes.error) throw balanceRes.error;
  if (last7Res.error) throw last7Res.error;
  if (upcomingRes.error) throw upcomingRes.error;
  if (goalsRes.error) throw goalsRes.error;
  if (planningRes.error) throw planningRes.error;

  const accounts = (accountsRes.data ?? []) as AccountRecord[];
  const transactions = (txRes.data ?? []) as TransactionRecord[];
  const balanceRow = (Array.isArray(balanceRes.data) ? balanceRes.data[0] : balanceRes.data) as
    | {
        liquid_accounts_cents?: number | string | null;
        investment_accounts_cents?: number | string | null;
        unlinked_paid_net_cents?: number | string | null;
      }
    | undefined;
  const last7Transactions = (last7Res.data ?? []) as Array<{
    kind: "income" | "expense";
    amount_cents: number;
    status: "pending" | "paid" | "overdue" | "canceled";
    competence_date: string;
  }>;
  const upcomingPayments = (upcomingRes.data ?? []) as TransactionRecord[];
  const goals = (goalsRes.data ?? []) as GoalRecord[];

  const summary = calculateMonthlySummary(transactions);
  const liquidAccountsCents = Number(balanceRow?.liquid_accounts_cents ?? 0);
  const investmentAccountsCents = Number(balanceRow?.investment_accounts_cents ?? 0);
  const unlinkedPaidNetCents = Number(balanceRow?.unlinked_paid_net_cents ?? 0);
  const generalBalanceCents = liquidAccountsCents + investmentAccountsCents + unlinkedPaidNetCents;
  const balanceBreakdown: GeneralBalanceBreakdown = {
    generalBalanceCents,
    liquidAccountsCents,
    investmentAccountsCents,
    unlinkedPaidNetCents,
    hasBreakdownDifference:
      generalBalanceCents !== liquidAccountsCents ||
      unlinkedPaidNetCents !== 0 ||
      investmentAccountsCents !== 0,
  };
  const last7Days = calculateLast7DaysWindow(last7Transactions, now);
  const planningRows = (planningRes.data ?? []) as Array<{
    amount_cents: number;
    status: "pending" | "paid" | "canceled";
    commitment: { direction?: "income" | "expense" } | { direction?: "income" | "expense" }[] | null;
  }>;
  const planningSummary = calculateMonthlyPlanningSummary(
    planningRows.map((row) => {
      const comm = Array.isArray(row.commitment) ? row.commitment[0] : row.commitment;
      return {
        direction: comm?.direction === "income" ? "income" : "expense",
        amount_cents: row.amount_cents,
        status: row.status,
      };
    })
  );

  return {
    accounts,
    transactions,
    upcomingPayments,
    goals,
    summary,
    totalBalanceCents: balanceBreakdown.generalBalanceCents,
    balanceBreakdown,
    last7Days,
    planningSummary,
  };
}

export async function createTransaction(input: {
  workspace_id: string;
  created_by: string;
  kind: "income" | "expense";
  description: string;
  amount_cents: number;
  competence_date: string;
  due_date?: string | null;
  status: "pending" | "paid";
  account_id?: string | null;
}) {
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      ...input,
      paid_at: input.status === "paid" ? input.competence_date : null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as TransactionRecord;
}

export async function updateTransaction(
  id: string,
  input: {
    kind: "income" | "expense";
    description: string;
    amount_cents: number;
    competence_date: string;
    due_date?: string | null;
    status: "pending" | "paid";
    account_id?: string | null;
  }
) {
  const { data, error } = await supabase
    .from("transactions")
    .update({
      ...input,
      paid_at: input.status === "paid" ? input.competence_date : null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return data as TransactionRecord;
}

export async function deleteTransaction(id: string) {
  const { error } = await supabase.from("transactions").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchTransactionsByRange(
  workspaceId: string,
  startDate: string,
  endDate: string
): Promise<TransactionRecord[]> {
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("workspace_id", workspaceId)
    .gte("competence_date", startDate)
    .lte("competence_date", endDate)
    .order("competence_date", { ascending: true });

  if (error) throw error;
  return (data ?? []) as TransactionRecord[];
}
