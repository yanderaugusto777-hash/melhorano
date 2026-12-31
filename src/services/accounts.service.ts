import { supabase } from "@/lib/supabase/client";
import { calculateAccountBalance } from "@/domain/finance";
import type { AccountRecord, TransactionRecord } from "@/services/finance.service";

export type AccountType = AccountRecord["type"];

export interface TransferRecord {
  id: string;
  workspace_id: string;
  from_account_id: string;
  to_account_id: string;
  amount_cents: number;
  transfer_date: string;
  description: string | null;
  created_at: string;
}

export interface AccountWithBalance extends AccountRecord {
  current_balance_cents: number;
  paid_income_cents: number;
  paid_expense_cents: number;
  transfers_in_cents: number;
  transfers_out_cents: number;
}

export async function fetchAccountsWithBalances(workspaceId: string): Promise<{
  accounts: AccountWithBalance[];
  transfers: TransferRecord[];
}> {
  const [accRes, txRes, trRes] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, workspace_id, name, type, institution, initial_balance_cents, is_active")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("id, account_id, kind, amount_cents, status")
      .eq("workspace_id", workspaceId)
      .eq("status", "paid")
      .not("account_id", "is", null),
    supabase
      .from("transfers")
      .select("id, workspace_id, from_account_id, to_account_id, amount_cents, transfer_date, description, created_at")
      .eq("workspace_id", workspaceId)
      .order("transfer_date", { ascending: false })
      .limit(30),
  ]);

  if (accRes.error) throw accRes.error;
  if (txRes.error) throw txRes.error;
  if (trRes.error) throw trRes.error;

  const rawAccounts = (accRes.data ?? []) as AccountRecord[];
  const paidTxs = (txRes.data ?? []) as Pick<TransactionRecord, "id" | "account_id" | "kind" | "amount_cents" | "status">[];
  const transfers = (trRes.data ?? []) as TransferRecord[];

  const accounts: AccountWithBalance[] = rawAccounts.map((acc) => {
    let paidIncomeCents = 0;
    let paidExpenseCents = 0;
    for (const tx of paidTxs) {
      if (tx.account_id !== acc.id) continue;
      if (tx.kind === "income") paidIncomeCents += tx.amount_cents;
      else paidExpenseCents += tx.amount_cents;
    }

    let transfersInCents = 0;
    let transfersOutCents = 0;
    for (const tr of transfers) {
      if (tr.to_account_id === acc.id) transfersInCents += tr.amount_cents;
      if (tr.from_account_id === acc.id) transfersOutCents += tr.amount_cents;
    }

    return {
      ...acc,
      paid_income_cents: paidIncomeCents,
      paid_expense_cents: paidExpenseCents,
      transfers_in_cents: transfersInCents,
      transfers_out_cents: transfersOutCents,
      current_balance_cents: calculateAccountBalance({
        initialBalanceCents: acc.initial_balance_cents,
        paidIncomeCents,
        paidExpenseCents,
        transfersInCents,
        transfersOutCents,
      }),
    };
  });

  return { accounts, transfers };
}

export async function createAccount(input: {
  workspace_id: string;
  owner_user_id: string;
  name: string;
  type: AccountType;
  institution?: string | null;
  initial_balance_cents: number;
}) {
  const { data, error } = await supabase
    .from("accounts")
    .insert({ ...input, is_active: true })
    .select()
    .single();
  if (error) throw error;
  return data as AccountRecord;
}

export async function updateAccount(
  id: string,
  input: {
    name?: string;
    type?: AccountType;
    institution?: string | null;
    initial_balance_cents?: number;
    is_active?: boolean;
  }
) {
  const { data, error } = await supabase.from("accounts").update(input).eq("id", id).select().single();
  if (error) throw error;
  return data as AccountRecord;
}

export async function createTransfer(input: {
  workspace_id: string;
  created_by: string;
  from_account_id: string;
  to_account_id: string;
  amount_cents: number;
  transfer_date: string;
  description?: string | null;
  idempotency_key: string;
}) {
  if (input.from_account_id === input.to_account_id) {
    throw new Error("A conta de origem e destino devem ser diferentes.");
  }
  if (input.amount_cents <= 0) {
    throw new Error("O valor da transferência deve ser maior que zero.");
  }

  const { data, error } = await supabase.from("transfers").insert(input).select().single();
  if (error) throw error;
  return data as TransferRecord;
}

export async function deleteTransfer(id: string, workspaceId: string) {
  const { error } = await supabase
    .from("transfers")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId);
  if (error) throw error;
}
