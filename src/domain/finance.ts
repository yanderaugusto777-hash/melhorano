/**
 * Motor financeiro puro do Melhorano MVP.
 * Todos os valores monetários são manipulados em centavos (inteiros) para evitar erros de ponto flutuante.
 */

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export function parseBRLToCents(input: string): number {
  const cleaned = input.replace(/[^\d,-]/g, "").replace(",", ".");
  const parsed = Number.parseFloat(cleaned);
  if (Number.isNaN(parsed)) return 0;
  return Math.round(parsed * 100);
}

/**
 * Divide um valor total em centavos em `count` parcelas exatas.
 * Qualquer diferença de centavos é distribuída 1 centavo por vez nas primeiras parcelas,
 * garantindo que a soma das parcelas seja exatamente igual a `totalCents`.
 */
export function splitInstallments(totalCents: number, count: number): number[] {
  if (count <= 0 || !Number.isInteger(count)) {
    throw new Error("A quantidade de parcelas deve ser um inteiro positivo.");
  }
  if (totalCents <= 0 || !Number.isInteger(totalCents)) {
    throw new Error("O valor total em centavos deve ser um inteiro positivo.");
  }

  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;

  return Array.from({ length: count }, (_, index) =>
    index < remainder ? base + 1 : base
  );
}

export interface SimpleTransaction {
  kind: "income" | "expense";
  amount_cents: number;
  status: "pending" | "paid" | "overdue" | "canceled";
}

export interface MonthlySummary {
  incomeCents: number;
  expenseCents: number;
  savingsCents: number;
  savingsRatePercent: number;
}

/**
 * Calcula receitas, despesas e economia do mês considerando lançamentos não cancelados.
 */
export function calculateMonthlySummary(transactions: SimpleTransaction[]): MonthlySummary {
  let incomeCents = 0;
  let expenseCents = 0;

  for (const tx of transactions) {
    if (tx.status === "canceled") continue;
    if (tx.kind === "income") {
      incomeCents += tx.amount_cents;
    } else if (tx.kind === "expense") {
      expenseCents += tx.amount_cents;
    }
  }

  const savingsCents = incomeCents - expenseCents;
  const savingsRatePercent =
    incomeCents > 0 ? Math.round((savingsCents / incomeCents) * 100) : 0;

  return {
    incomeCents,
    expenseCents,
    savingsCents,
    savingsRatePercent,
  };
}

/**
 * Calcula o saldo atual de uma conta:
 * saldo_inicial + receitas pagas - despesas pagas + transferências recebidas - transferências enviadas.
 */
export function calculateAccountBalance(params: {
  initialBalanceCents: number;
  paidIncomeCents: number;
  paidExpenseCents: number;
  transfersInCents: number;
  transfersOutCents: number;
}): number {
  return (
    params.initialBalanceCents +
    params.paidIncomeCents -
    params.paidExpenseCents +
    params.transfersInCents -
    params.transfersOutCents
  );
}

export function calculateProgressPercent(currentCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((currentCents / targetCents) * 100)));
}

export interface WorkspaceBalanceAccount {
  initial_balance_cents: number;
  is_active: boolean;
}

export interface WorkspaceBalanceTransaction {
  kind: "income" | "expense";
  amount_cents: number;
  status: "pending" | "paid" | "overdue" | "canceled";
  credit_card_id?: string | null;
}

/**
 * Calcula o saldo global do espaço financeiro:
 * - Soma initial_balance_cents apenas de contas ativas
 * - Soma receitas pagas e subtrai despesas pagas que não sejam compras no cartão de crédito
 * - Ignora lançamentos pendentes, vencidos ou cancelados
 * - Transferências entre contas se anulam no saldo global (+entrada -saída = 0)
 */
export function calculateWorkspaceBalance(
  accounts: WorkspaceBalanceAccount[],
  transactions: WorkspaceBalanceTransaction[]
): number {
  const initialSum = accounts
    .filter((a) => a.is_active)
    .reduce((acc, a) => acc + a.initial_balance_cents, 0);

  const paidNet = transactions
    .filter((t) => t.status === "paid" && !t.credit_card_id)
    .reduce((acc, t) => acc + (t.kind === "income" ? t.amount_cents : -t.amount_cents), 0);

  return initialSum + paidNet;
}

export function filterTransactions<T extends { kind: "income" | "expense"; description: string }>(
  items: T[],
  kindFilter: "all" | "income" | "expense",
  search: string
): T[] {
  const normalized = search.trim().toLowerCase();
  return items
    .filter((t) => kindFilter === "all" || t.kind === kindFilter)
    .filter((t) => !normalized || t.description.toLowerCase().includes(normalized));
}
