import { describe, expect, it } from "vitest";
import {
  calculateAccountBalance,
  calculateMonthlySummary,
  calculateProgressPercent,
  formatBRL,
  parseBRLToCents,
  splitInstallments,
} from "@/domain/finance";

describe("Motor financeiro (centavos)", () => {
  it("divide parcelas somando exatamente o valor original", () => {
    const parts = splitInstallments(10000, 3); // R$ 100,00 em 3x
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((acc, v) => acc + v, 0)).toBe(10000);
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

  it("formata e converte valores BRL corretamente", () => {
    expect(parseBRLToCents("1.234,56")).toBe(123456);
    expect(formatBRL(123456)).toContain("1.234,56");
    expect(calculateProgressPercent(15000, 20000)).toBe(75);
  });
});
