import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  calculateAccountBalance,
  calculateGeneralBalanceBreakdown,
  calculateLast7DaysWindow,
  calculateMonthlyGoalEstimate,
  calculateMonthlyPlanningSummary,
  calculateMonthlySummary,
  calculateProgressPercent,
  calculateWorkspaceBalance,
  computeFirstCardDueDate,
  computeNextDueDate,
  computeNextMonthlyOccurrenceISO,
  filterTransactions,
  formatBRL,
  parseBRLToCents,
  splitInstallments,
  summarizeCommitments,
} from "@/domain/finance";

describe("Motor financeiro (centavos)", () => {
  it("divide parcelas somando exatamente o valor original", () => {
    const parts = splitInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((acc, v) => acc + v, 0)).toBe(10000);
  });

  it("rejeita valores ou parcelas inválidas em splitInstallments", () => {
    expect(() => splitInstallments(0, 3)).toThrow();
    expect(() => splitInstallments(-100, 3)).toThrow();
    expect(() => splitInstallments(1000, 0)).toThrow();
  });

  it("calcula resumo mensal ignorando lançamentos cancelados", () => {
    const summary = calculateMonthlySummary([
      { kind: "income", amount_cents: 850000, status: "paid" },
      { kind: "expense", amount_cents: 425000, status: "paid" },
      { kind: "expense", amount_cents: 99900, status: "canceled" },
    ]);

    expect(summary.incomeCents).toBe(850000);
    expect(summary.expenseCents).toBe(425000);
    expect(summary.savingsCents).toBe(425000);
    expect(summary.savingsRatePercent).toBe(50);
  });

  it("calcula saldo da conta considerando transferências sem afetar receitas/despesas", () => {
    const balance = calculateAccountBalance({
      initialBalanceCents: 100000,
      paidIncomeCents: 500000,
      paidExpenseCents: 200000,
      transfersInCents: 50000,
      transfersOutCents: 30000,
    });
    expect(balance).toBe(420000);
  });

  it("calcula saldo global somando contas ativas, ignorando inativas, pendentes e compras no cartão", () => {
    const balance = calculateWorkspaceBalance(
      [
        { initial_balance_cents: 100000, is_active: true },
        { initial_balance_cents: 50000, is_active: true },
        { initial_balance_cents: 999900, is_active: false },
      ],
      [
        { kind: "income", amount_cents: 200000, status: "paid", credit_card_id: null },
        { kind: "expense", amount_cents: 80000, status: "paid", credit_card_id: null },
        { kind: "expense", amount_cents: 30000, status: "pending", credit_card_id: null },
        { kind: "expense", amount_cents: 45000, status: "paid", credit_card_id: "card-1" },
      ]
    );
    // 1000 + 500 + 2000 - 800 = 2700 (270000 centavos)
    expect(balance).toBe(270000);
  });

  it("filtra lançamentos por tipo e busca na descrição", () => {
    const items = [
      { kind: "income" as const, description: "Salário Mensal" },
      { kind: "expense" as const, description: "Supermercado" },
      { kind: "expense" as const, description: "Aluguel" },
    ];

    expect(filterTransactions(items, "income", "")).toHaveLength(1);
    expect(filterTransactions(items, "expense", "merc")).toEqual([
      { kind: "expense", description: "Supermercado" },
    ]);
    expect(filterTransactions(items, "all", "al")).toHaveLength(2);
  });

  it("formata e converte valores BRL corretamente", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(formatBRL(123456)).toContain("1.234,56");
    expect(calculateProgressPercent(15000, 20000)).toBe(75);
  });

  it("desconta pagamento de fatura do saldo quando account_id e credit_card_id estão preenchidos", () => {
    const balance = calculateWorkspaceBalance(
      [{ initial_balance_cents: 200000, is_active: true }],
      [
        // Compra no cartão (account_id null, credit_card_id preenchido) -> NÃO altera saldo
        { kind: "expense", amount_cents: 50000, status: "paid", account_id: null, credit_card_id: "card-1" },
        // Pagamento da fatura (account_id preenchido, credit_card_id preenchido) -> DIMINUI saldo
        { kind: "expense", amount_cents: 50000, status: "paid", account_id: "acc-1", credit_card_id: "card-1" },
      ]
    );
    expect(balance).toBe(150000);
  });

  it("calcula fechamento e vencimento do cartão respeitando dia de fechamento e fevereiro", () => {
    // Fecha dia 10, vence dia 17: compra dia 9 entra no mês atual (17/01)
    expect(computeFirstCardDueDate("2027-01-09", 10, 17)).toBe("2027-01-17");
    // Compra dia 10 ou 11 entra no próximo ciclo (17/02)
    expect(computeFirstCardDueDate("2027-01-10", 10, 17)).toBe("2027-02-17");
    // Dia 31 em fevereiro ajusta para 28/02
    expect(addMonthsClamped("2027-01-31", 1, 31)).toBe("2027-02-28");
  });

  it("converte valores monetários extremos e inválidos em centavos inteiros", () => {
    expect(parseBRLToCents("0,01")).toBe(1);
    expect(parseBRLToCents("0,03")).toBe(3);
    expect(parseBRLToCents("999.999,99")).toBe(99999999);
    expect(parseBRLToCents("R$ 10,50")).toBe(1050);
    expect(parseBRLToCents("")).toBe(0);
    expect(parseBRLToCents("abc")).toBe(0);
    expect(parseBRLToCents("0,00")).toBe(0);
  });

  it("divide parcelamentos de 2x, 3x, 6x, 10x e 12x preservando soma exata sem valores negativos", () => {
    const cases: Array<[number, number]> = [
      [1, 2],
      [3, 2],
      [10000, 3],
      [10001, 6],
      [99999, 10],
      [100000, 12],
    ];
    for (const [total, count] of cases) {
      const parts = splitInstallments(total, count);
      expect(parts).toHaveLength(count);
      expect(parts.reduce((acc, v) => acc + v, 0)).toBe(total);
      for (const p of parts) {
        expect(Number.isInteger(p)).toBe(true);
        expect(p).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("trata datas de fechamento, ano bissexto e virada de ano", () => {
    // Dia anterior, exato e posterior ao fechamento (fecha 10, vence 17)
    expect(computeFirstCardDueDate("2027-03-09", 10, 17)).toBe("2027-03-17");
    expect(computeFirstCardDueDate("2027-03-10", 10, 17)).toBe("2027-04-17");
    expect(computeFirstCardDueDate("2027-03-11", 10, 17)).toBe("2027-04-17");
    // Virada de ano (dezembro após fechamento -> janeiro do ano seguinte)
    expect(computeFirstCardDueDate("2026-12-15", 10, 17)).toBe("2027-01-17");
    // Fevereiro em ano bissexto (2028) vs comum (2027) para vencimento 29/30/31
    expect(addMonthsClamped("2028-01-31", 1, 29)).toBe("2028-02-29");
    expect(addMonthsClamped("2028-01-31", 1, 31)).toBe("2028-02-29");
    expect(addMonthsClamped("2027-01-31", 1, 29)).toBe("2027-02-28");
  });

  it("calcula resumo financeiro sem receitas, sem despesas e sem NaN/Infinity", () => {
    const noIncome = calculateMonthlySummary([
      { kind: "expense", amount_cents: 5000, status: "paid" },
    ]);
    expect(noIncome).toEqual({
      incomeCents: 0,
      expenseCents: 5000,
      savingsCents: -5000,
      savingsRatePercent: 0,
    });
    expect(Number.isFinite(noIncome.savingsRatePercent)).toBe(true);

    const onlyIncome = calculateMonthlySummary([
      { kind: "income", amount_cents: 10000, status: "paid" },
      { kind: "income", amount_cents: 5000, status: "canceled" },
    ]);
    expect(onlyIncome).toEqual({
      incomeCents: 10000,
      expenseCents: 0,
      savingsCents: 10000,
      savingsRatePercent: 100,
    });
  });

  it("preserva patrimônio total em transferências entre múltiplas contas", () => {
    const accA = calculateAccountBalance({
      initialBalanceCents: 100000,
      paidIncomeCents: 20000,
      paidExpenseCents: 5000,
      transfersInCents: 0,
      transfersOutCents: 30000,
    });
    const accB = calculateAccountBalance({
      initialBalanceCents: 50000,
      paidIncomeCents: 0,
      paidExpenseCents: 10000,
      transfersInCents: 30000,
      transfersOutCents: 15000,
    });
    const accC = calculateAccountBalance({
      initialBalanceCents: 0,
      paidIncomeCents: 0,
      paidExpenseCents: 0,
      transfersInCents: 15000,
      transfersOutCents: 0,
    });
    // Patrimônio líquido total = (100000+50000+0) + 20000 - (5000+10000) = 155000
    expect(accA + accB + accC).toBe(155000);
  });

  it("atualiza saldos corretamente em sequência de criação, edição e exclusão", () => {
    const accounts = [{ initial_balance_cents: 10000, is_active: true }];
    // 1. Criar despesa de R$ 100,00 (10000) -> saldo 0
    const afterCreate = calculateWorkspaceBalance(accounts, [
      { kind: "expense", amount_cents: 10000, status: "paid", credit_card_id: null },
    ]);
    expect(afterCreate).toBe(0);

    // 2. Editar despesa para R$ 150,00 (15000) -> saldo -5000
    const afterEdit = calculateWorkspaceBalance(accounts, [
      { kind: "expense", amount_cents: 15000, status: "paid", credit_card_id: null },
    ]);
    expect(afterEdit).toBe(-5000);

    // 3. Excluir despesa -> saldo volta para 10000
    const afterDelete = calculateWorkspaceBalance(accounts, []);
    expect(afterDelete).toBe(10000);
  });

  it("calcula estimativa mensal de meta financeira sem afetar saldos", () => {
    const est = calculateMonthlyGoalEstimate(120000, 20000, "2027-06-30", new Date("2027-01-15T12:00:00Z"));
    expect(est).toEqual({
      remainingCents: 100000,
      monthsRemaining: 6,
      monthlyCents: 16667,
    });
    expect(calculateMonthlyGoalEstimate(100000, 100000, "2027-06-30")).toBeNull();
    expect(calculateMonthlyGoalEstimate(100000, 20000, null)).toBeNull();
  });

  it("calcula próximas datas de recorrência (mensal, semanal, anual e bissexto)", () => {
    expect(computeNextDueDate("2027-01-31", "monthly", 31)).toBe("2027-02-28");
    expect(computeNextDueDate("2028-01-31", "monthly", 31)).toBe("2028-02-29");
    expect(computeNextDueDate("2026-12-30", "weekly", 30)).toBe("2027-01-06");
    expect(computeNextDueDate("2024-02-29", "yearly", 29)).toBe("2025-02-28");
    expect(computeNextDueDate("2026-12-30", "one_time", 30)).toBeNull();
  });

  it("resume compromissos com vencidos consecutivos sem pagamento, hoje, 7 dias e mês", () => {
    const summary = summarizeCommitments(
      [
        { due_date: "2026-11-10", amount_cents: 12000, status: "pending" },
        { due_date: "2026-12-10", amount_cents: 12000, status: "pending" },
        { due_date: "2026-12-30", amount_cents: 5000, status: "pending" },
        { due_date: "2027-01-03", amount_cents: 8000, status: "pending" },
        { due_date: "2026-10-10", amount_cents: 12000, status: "paid" },
      ],
      "2026-12-30"
    );
    expect(summary).toEqual({
      overdueCents: 24000,
      dueTodayCents: 5000,
      next7DaysCents: 13000,
      thisMonthCents: 17000,
      totalRemainingCents: 37000,
    });
  });
});

describe("calculateGeneralBalanceBreakdown", () => {
  it("reconcilia contas líquidas, investimentos, transferências, cartão e lançamentos sem conta", () => {
    const res = calculateGeneralBalanceBreakdown({
      accounts: [
        { id: "a1", type: "checking", initial_balance_cents: 100000 },
        { id: "a2", type: "wallet", initial_balance_cents: 0 },
        { id: "inv1", type: "investment", initial_balance_cents: 50000 },
      ],
      paidTransactions: [
        { kind: "income", amount_cents: 50000, account_id: "a1", credit_card_id: null },
        { kind: "expense", amount_cents: 12000, account_id: "a1", credit_card_id: null },
        { kind: "expense", amount_cents: 10000, account_id: "a2", credit_card_id: null },
        { kind: "expense", amount_cents: 10000, account_id: null, credit_card_id: "card1" },
        { kind: "income", amount_cents: 150000, account_id: null, credit_card_id: null },
        { kind: "expense", amount_cents: 27000, account_id: null, credit_card_id: null },
      ],
      transfers: [
        { from_account_id: "a1", to_account_id: "a2", amount_cents: 40000 },
      ],
    });

    expect(res.liquidAccountsCents).toBe(128000);
    expect(res.investmentAccountsCents).toBe(50000);
    expect(res.unlinkedPaidNetCents).toBe(123000);
    expect(res.generalBalanceCents).toBe(301000);
    expect(res.hasBreakdownDifference).toBe(true);
  });

  it("não sinaliza diferença quando tudo está em contas líquidas", () => {
    const res = calculateGeneralBalanceBreakdown({
      accounts: [{ id: "a1", type: "checking", initial_balance_cents: 10000 }],
      paidTransactions: [{ kind: "income", amount_cents: 5000, account_id: "a1", credit_card_id: null }],
      transfers: [],
    });

    expect(res.liquidAccountsCents).toBe(15000);
    expect(res.generalBalanceCents).toBe(15000);
    expect(res.hasBreakdownDifference).toBe(false);
  });
});

describe("calculateLast7DaysWindow", () => {
  it("retorna 7 dias exatos na virada de ano e calcula somente o período", () => {
    const ref = new Date(2027, 0, 2);
    const res = calculateLast7DaysWindow(
      [
        { kind: "income", amount_cents: 100000, status: "paid", competence_date: "2026-12-20" },
        { kind: "income", amount_cents: 20000, status: "paid", competence_date: "2026-12-27" },
        { kind: "expense", amount_cents: 5000, status: "paid", competence_date: "2027-01-01" },
        { kind: "expense", amount_cents: 99999, status: "canceled", competence_date: "2027-01-02" },
      ],
      ref
    );

    expect(res.days).toHaveLength(7);
    expect(res.days[0]?.dateISO).toBe("2026-12-27");
    expect(res.days[6]?.dateISO).toBe("2027-01-02");
    expect(res.incomeCents).toBe(20000);
    expect(res.expenseCents).toBe(5000);
    expect(res.netCents).toBe(15000);
    expect(res.hasActivity).toBe(true);
  });

  it("retorna hasActivity false quando não há movimentações", () => {
    const res = calculateLast7DaysWindow([], new Date(2026, 11, 30));
    expect(res.days).toHaveLength(7);
    expect(res.netCents).toBe(0);
    expect(res.hasActivity).toBe(false);
  });
});

describe("calculateMonthlyPlanningSummary", () => {
  it("separa previsto a receber/pagar e realizado sem incluir cancelados", () => {
    const res = calculateMonthlyPlanningSummary([
      { direction: "income", amount_cents: 250000, status: "paid" },
      { direction: "income", amount_cents: 50000, status: "pending" },
      { direction: "expense", amount_cents: 90000, status: "paid" },
      { direction: "expense", amount_cents: 30000, status: "pending" },
      { direction: "expense", amount_cents: 10000, status: "canceled" },
    ]);

    expect(res.expectedIncomeCents).toBe(300000);
    expect(res.receivedIncomeCents).toBe(250000);
    expect(res.expectedExpenseCents).toBe(120000);
    expect(res.paidExpenseCents).toBe(90000);
    expect(res.expectedNetCents).toBe(180000);
  });
});

describe("computeNextMonthlyOccurrenceISO", () => {
  it("usa o mês atual quando o dia ainda não chegou (hoje 15, dia 20)", () => {
    expect(computeNextMonthlyOccurrenceISO(20, new Date(2026, 11, 15))).toBe("2026-12-20");
  });

  it("usa o próximo mês quando o dia já passou (hoje 25, dia 20)", () => {
    expect(computeNextMonthlyOccurrenceISO(20, new Date(2026, 11, 25))).toBe("2027-01-20");
  });

  it("usa o mês atual quando é exatamente hoje (hoje 20, dia 20)", () => {
    expect(computeNextMonthlyOccurrenceISO(20, new Date(2026, 11, 20))).toBe("2026-12-20");
  });

  it("limita dia 31 ao último dia de fevereiro e preserva continuidade", () => {
    expect(computeNextMonthlyOccurrenceISO(31, new Date(2027, 1, 10))).toBe("2027-02-28");
    expect(computeNextMonthlyOccurrenceISO(31, new Date(2024, 1, 10))).toBe("2024-02-29");
  });
});
