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

export interface GeneralBalanceBreakdown {
  generalBalanceCents: number;
  liquidAccountsCents: number;
  investmentAccountsCents: number;
  unlinkedPaidNetCents: number;
  hasBreakdownDifference: boolean;
}

/**
 * Reconcilia o Saldo Geral do usuário:
 * - liquidAccountsCents: soma dos saldos atuais das contas ativas líquidas (type !== "investment").
 * - investmentAccountsCents: soma dos saldos atuais das contas ativas de investimento.
 * - unlinkedPaidNetCents: resultado líquido de lançamentos pagos sem conta e sem cartão vinculados.
 * Compras no cartão (credit_card_id != null e account_id == null) não entram aqui para evitar duplicidade
 * com o pagamento da fatura (que já debita a conta). Transferências entre contas líquidas se anulam no agregado.
 */
export function calculateGeneralBalanceBreakdown(params: {
  accounts: Array<{ id: string; type?: string; initial_balance_cents: number }>;
  paidTransactions: Array<{
    kind: "income" | "expense";
    amount_cents: number;
    account_id: string | null;
    credit_card_id: string | null;
  }>;
  transfers: Array<{
    from_account_id: string;
    to_account_id: string;
    amount_cents: number;
  }>;
}): GeneralBalanceBreakdown {
  const accountBalances = new Map<string, number>();
  for (const acc of params.accounts) {
    accountBalances.set(acc.id, acc.initial_balance_cents);
  }

  let unlinkedPaidNetCents = 0;

  for (const tx of params.paidTransactions) {
    const delta = tx.kind === "income" ? tx.amount_cents : -tx.amount_cents;
    if (tx.account_id) {
      if (accountBalances.has(tx.account_id)) {
        accountBalances.set(tx.account_id, (accountBalances.get(tx.account_id) ?? 0) + delta);
      }
    } else if (!tx.credit_card_id) {
      unlinkedPaidNetCents += delta;
    }
  }

  for (const tr of params.transfers) {
    if (accountBalances.has(tr.from_account_id)) {
      accountBalances.set(tr.from_account_id, (accountBalances.get(tr.from_account_id) ?? 0) - tr.amount_cents);
    }
    if (accountBalances.has(tr.to_account_id)) {
      accountBalances.set(tr.to_account_id, (accountBalances.get(tr.to_account_id) ?? 0) + tr.amount_cents);
    }
  }

  let liquidAccountsCents = 0;
  let investmentAccountsCents = 0;

  for (const acc of params.accounts) {
    const bal = accountBalances.get(acc.id) ?? acc.initial_balance_cents;
    if (acc.type === "investment") {
      investmentAccountsCents += bal;
    } else {
      liquidAccountsCents += bal;
    }
  }

  const generalBalanceCents = liquidAccountsCents + investmentAccountsCents + unlinkedPaidNetCents;
  const hasBreakdownDifference =
    generalBalanceCents !== liquidAccountsCents ||
    unlinkedPaidNetCents !== 0 ||
    investmentAccountsCents !== 0;

  return {
    generalBalanceCents,
    liquidAccountsCents,
    investmentAccountsCents,
    unlinkedPaidNetCents,
    hasBreakdownDifference,
  };
}

export interface Last7DaysDay {
  dateISO: string;
  day: string;
  income: number;
  expense: number;
}

export interface Last7DaysSummary {
  days: Last7DaysDay[];
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  hasActivity: boolean;
}

function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Calcula exatamente os últimos 7 dias (hoje e os 6 dias anteriores) em horário local,
 * retornando série diária e totais exclusivos desse intervalo.
 */
export function calculateLast7DaysWindow(
  transactions: Array<{
    kind: "income" | "expense";
    amount_cents: number;
    status: "pending" | "paid" | "overdue" | "canceled";
    competence_date: string;
  }>,
  referenceDate = new Date()
): Last7DaysSummary {
  const base = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const dateKeys: string[] = [];
  const byDate = new Map<string, { incomeCents: number; expenseCents: number }>();

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
    const iso = toLocalISODate(d);
    dateKeys.push(iso);
    byDate.set(iso, { incomeCents: 0, expenseCents: 0 });
  }

  let incomeCents = 0;
  let expenseCents = 0;

  for (const tx of transactions) {
    if (tx.status === "canceled") continue;
    const bucket = byDate.get(tx.competence_date);
    if (!bucket) continue;
    if (tx.kind === "income") {
      bucket.incomeCents += tx.amount_cents;
      incomeCents += tx.amount_cents;
    } else {
      bucket.expenseCents += tx.amount_cents;
      expenseCents += tx.amount_cents;
    }
  }

  const days: Last7DaysDay[] = dateKeys.map((dateISO) => {
    const b = byDate.get(dateISO)!;
    return {
      dateISO,
      day: `${dateISO.slice(8, 10)}/${dateISO.slice(5, 7)}`,
      income: b.incomeCents / 100,
      expense: b.expenseCents / 100,
    };
  });

  return {
    days,
    incomeCents,
    expenseCents,
    netCents: incomeCents - expenseCents,
    hasActivity: incomeCents > 0 || expenseCents > 0,
  };
}

export function calculateProgressPercent(currentCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((currentCents / targetCents) * 100)));
}

export function calculateMonthlyGoalEstimate(
  targetCents: number,
  currentCents: number,
  deadlineISO: string | null,
  now = new Date()
): { remainingCents: number; monthsRemaining: number; monthlyCents: number } | null {
  const remainingCents = Math.max(0, targetCents - currentCents);
  if (remainingCents === 0 || !deadlineISO) return null;

  const [yStr, mStr] = deadlineISO.split("-");
  const targetYear = Number(yStr);
  const targetMonth = Number(mStr);
  if (!Number.isFinite(targetYear) || !Number.isFinite(targetMonth)) return null;

  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const monthsRemaining = Math.max(1, (targetYear - currentYear) * 12 + (targetMonth - currentMonth) + 1);
  const monthlyCents = Math.ceil(remainingCents / monthsRemaining);

  return { remainingCents, monthsRemaining, monthlyCents };
}

export interface WorkspaceBalanceAccount {
  initial_balance_cents: number;
  is_active: boolean;
}

export interface WorkspaceBalanceTransaction {
  kind: "income" | "expense";
  amount_cents: number;
  status: "pending" | "paid" | "overdue" | "canceled";
  account_id?: string | null;
  credit_card_id?: string | null;
}

/**
 * Calcula o saldo global do espaço financeiro:
 * - Soma initial_balance_cents apenas de contas ativas
 * - Despesa/receita direta (account_id != null, credit_card_id == null): altera saldo
 * - Compra no cartão (account_id == null, credit_card_id != null): NÃO altera saldo
 * - Pagamento de fatura (account_id != null, credit_card_id != null): altera saldo
 * - Lançamentos antigos sem conta e sem cartão: alteram saldo
 */
export function calculateWorkspaceBalance(
  accounts: WorkspaceBalanceAccount[],
  transactions: WorkspaceBalanceTransaction[]
): number {
  const initialSum = accounts
    .filter((a) => a.is_active)
    .reduce((acc, a) => acc + a.initial_balance_cents, 0);

  const paidNet = transactions
    .filter((t) => t.status === "paid" && (Boolean(t.account_id) || !t.credit_card_id))
    .reduce((acc, t) => acc + (t.kind === "income" ? t.amount_cents : -t.amount_cents), 0);

  return initialSum + paidNet;
}

/**
 * Calcula a data de vencimento da 1ª parcela de uma compra no cartão.
 * Regra uniforme: compras com dia < closingDay entram no ciclo atual; dia >= closingDay entram no próximo ciclo.
 * Meses curtos (ex: dia 31 em fevereiro) são ajustados para o último dia válido do mês.
 */
export function computeFirstCardDueDate(purchaseDateISO: string, closingDay: number, dueDay: number): string {
  const [yStr, mStr, dStr] = purchaseDateISO.split("-");
  const year = Number(yStr);
  const month0 = Number(mStr) - 1;
  const day = Number(dStr);

  let targetMonth0 = day >= closingDay ? month0 + 1 : month0;
  if (dueDay < closingDay) {
    targetMonth0 += 1;
  }

  const targetDate = new Date(year, targetMonth0, 1);
  const lastDay = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(dueDay, lastDay);

  const yy = targetDate.getFullYear();
  const mm = String(targetDate.getMonth() + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function addMonthsClamped(baseDateISO: string, monthsToAdd: number, preferredDay: number): string {
  const [yStr, mStr] = baseDateISO.split("-");
  const target = new Date(Number(yStr), Number(mStr) - 1 + monthsToAdd, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(preferredDay, lastDay);
  const yy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, "0");
  const dd = String(clampedDay).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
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

export function computeNextDueDate(
  dueDateISO: string,
  frequency: "monthly" | "weekly" | "yearly" | "one_time",
  dueDay: number
): string | null {
  if (frequency === "one_time") return null;
  if (frequency === "monthly") return addMonthsClamped(dueDateISO, 1, dueDay);
  if (frequency === "yearly") return addMonthsClamped(dueDateISO, 12, dueDay);
  const [y = 2026, m = 1, d = 1] = dueDateISO.split("-").map(Number);
  const dt = new Date(y, m - 1, d + 7);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

export function summarizeCommitments(
  occurrences: Array<{ due_date: string; amount_cents: number; status: "pending" | "paid" | "canceled" }>,
  todayISO: string
) {
  const [y = 2026, m = 1, d = 1] = todayISO.split("-").map(Number);
  const plus7 = new Date(y, m - 1, d + 7);
  const plus7ISO = `${plus7.getFullYear()}-${String(plus7.getMonth() + 1).padStart(2, "0")}-${String(plus7.getDate()).padStart(2, "0")}`;
  const monthPrefix = todayISO.slice(0, 7);

  let overdueCents = 0;
  let dueTodayCents = 0;
  let next7DaysCents = 0;
  let thisMonthCents = 0;
  let totalRemainingCents = 0;

  for (const occ of occurrences) {
    if (occ.status !== "pending") continue;
    totalRemainingCents += occ.amount_cents;
    if (occ.due_date < todayISO) overdueCents += occ.amount_cents;
    if (occ.due_date === todayISO) dueTodayCents += occ.amount_cents;
    if (occ.due_date >= todayISO && occ.due_date <= plus7ISO) next7DaysCents += occ.amount_cents;
    if (occ.due_date.startsWith(monthPrefix)) thisMonthCents += occ.amount_cents;
  }

  return {
    overdueCents,
    dueTodayCents,
    next7DaysCents,
    thisMonthCents,
    totalRemainingCents,
  };
}

export interface MonthlyPlanningSummary {
  expectedIncomeCents: number;
  receivedIncomeCents: number;
  expectedExpenseCents: number;
  paidExpenseCents: number;
  expectedNetCents: number;
}

/**
 * Calcula o resumo mensal de Planejamento (previsto x realizado),
 * sem alterar o saldo real. Os valores previstos incluem o total planejado do mês (pendentes + confirmados).
 */
export function calculateMonthlyPlanningSummary(
  occurrences: Array<{
    direction: "income" | "expense";
    amount_cents: number;
    status: "pending" | "paid" | "canceled";
  }>
): MonthlyPlanningSummary {
  let expectedIncomeCents = 0;
  let receivedIncomeCents = 0;
  let expectedExpenseCents = 0;
  let paidExpenseCents = 0;

  for (const occ of occurrences) {
    if (occ.status === "canceled") continue;
    if (occ.direction === "income") {
      expectedIncomeCents += occ.amount_cents;
      if (occ.status === "paid") receivedIncomeCents += occ.amount_cents;
    } else {
      expectedExpenseCents += occ.amount_cents;
      if (occ.status === "paid") paidExpenseCents += occ.amount_cents;
    }
  }

  return {
    expectedIncomeCents,
    receivedIncomeCents,
    expectedExpenseCents,
    paidExpenseCents,
    expectedNetCents: expectedIncomeCents - expectedExpenseCents,
  };
}

/**
 * Calcula a primeira ocorrência mensal válida (YYYY-MM-DD) a partir do dia do mês (1..31)
 * e da data de referência local.
 * - Se o dia ainda não passou no mês atual (ou é hoje), retorna no mês atual (limitado ao último dia do mês).
 * - Se o dia já passou no mês atual, retorna no próximo mês (limitado ao último dia do próximo mês).
 */
export function computeNextMonthlyOccurrenceISO(dueDay: number, referenceDate = new Date()): string {
  const safeDay = Math.min(31, Math.max(1, Math.trunc(dueDay) || 1));
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();

  const lastDayThisMonth = new Date(year, month + 1, 0).getDate();
  const targetThisMonth = Math.min(safeDay, lastDayThisMonth);

  const targetYear = targetThisMonth >= todayDay ? year : year + (month === 11 ? 1 : 0);
  const targetMonth = targetThisMonth >= todayDay ? month : (month + 1) % 12;
  const lastDayTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const finalDay = Math.min(safeDay, lastDayTargetMonth);

  return `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(finalDay).padStart(2, "0")}`;
}
