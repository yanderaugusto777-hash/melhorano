import { describe, expect, it } from "vitest";
import {
  addMonthsClamped,
  calculateAccountBalance,
  calculateMonthlySummary,
  calculateProgressPercent,
  calculateWorkspaceBalance,
  computeFirstCardDueDate,
  filterTransactions,
  formatBRL,
  parseBRLToCents,
  splitInstallments,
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
});
