import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, BarChart3, CalendarClock, CalendarDays, CreditCard, LayoutDashboard, Leaf, LogOut, Menu, Settings, Target, Wallet, X } from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import { fetchTransactionsByRange } from "@/services/finance.service";
import { InfoTip } from "@/components/InfoTip";
import { calculateMonthlySummary, formatBRL } from "@/domain/finance";

export const Route = createFileRoute("/evolucao")({
  head: () => ({
    meta: [{ title: "Evolução Financeira — Melhorano" }],
  }),
  component: EvolucaoPage,
});

type PeriodPreset = "current_month" | "previous_month" | "last_3_months" | "last_6_months" | "current_year";

const monthShort = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const monthFull = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function getRangeForPreset(preset: PeriodPreset, now = new Date()): { start: string; end: string; label: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const pad = (n: number) => String(n).padStart(2, "0");

  if (preset === "current_month") {
    const last = new Date(y, m + 1, 0).getDate();
    return { start: `${y}-${pad(m + 1)}-01`, end: `${y}-${pad(m + 1)}-${pad(last)}`, label: `${monthFull[m]} de ${y}` };
  }
  if (preset === "previous_month") {
    const d = new Date(y, m - 1, 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return {
      start: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`,
      end: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(last)}`,
      label: `${monthFull[d.getMonth()]} de ${d.getFullYear()}`,
    };
  }
  if (preset === "last_3_months") {
    const d = new Date(y, m - 2, 1);
    const last = new Date(y, m + 1, 0).getDate();
    return {
      start: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`,
      end: `${y}-${pad(m + 1)}-${pad(last)}`,
      label: "Últimos 3 meses",
    };
  }
  if (preset === "last_6_months") {
    const d = new Date(y, m - 5, 1);
    const last = new Date(y, m + 1, 0).getDate();
    return {
      start: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`,
      end: `${y}-${pad(m + 1)}-${pad(last)}`,
      label: "Últimos 6 meses",
    };
  }
  return { start: `${y}-01-01`, end: `${y}-12-31`, label: `Ano de ${y}` };
}

function EvolucaoPage() {
  const navigate = useNavigate();
  const [preset, setPreset] = useState<PeriodPreset>("last_3_months");
  const [menu, setMenu] = useState(false);

  const { data: userContext, isLoading: authLoading } = useQuery({
    queryKey: ["user-context"],
    queryFn: fetchUserContext,
    retry: false,
  });

  useEffect(() => {
    if (!authLoading && userContext === null) {
      void navigate({ to: "/login" });
    }
  }, [authLoading, userContext, navigate]);

  const workspaceId = userContext?.workspace?.id;
  const range = useMemo(() => getRangeForPreset(preset), [preset]);

  const { data: transactions = [], isLoading: dataLoading } = useQuery({
    queryKey: ["evolucao-transactions", workspaceId, range.start, range.end],
    queryFn: () => fetchTransactionsByRange(workspaceId!, range.start, range.end),
    enabled: Boolean(workspaceId),
  });

  const summary = useMemo(() => calculateMonthlySummary(transactions), [transactions]);

  const monthlyComparison = useMemo(() => {
    const map = new Map<string, { key: string; label: string; incomeCents: number; expenseCents: number }>();
    for (const tx of transactions) {
      if (tx.status === "canceled") continue;
      const ym = tx.competence_date.slice(0, 7);
      const [yStr, mStr] = ym.split("-");
      const mIdx = Number(mStr) - 1;
      const entry = map.get(ym) ?? {
        key: ym,
        label: `${monthShort[mIdx] ?? mStr}/${yStr?.slice(2)}`,
        incomeCents: 0,
        expenseCents: 0,
      };
      if (tx.kind === "income") entry.incomeCents += tx.amount_cents;
      else entry.expenseCents += tx.amount_cents;
      map.set(ym, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((item) => ({
        ...item,
        income: item.incomeCents / 100,
        expense: item.expenseCents / 100,
        netCents: item.incomeCents - item.expenseCents,
      }));
  }, [transactions]);

  const dailySeries = useMemo(() => {
    const map = new Map<string, { date: string; label: string; income: number; expense: number }>();
    for (const tx of transactions) {
      if (tx.status === "canceled") continue;
      const d = tx.competence_date;
      const day = d.slice(8, 10);
      const mIdx = Number(d.slice(5, 7)) - 1;
      const entry = map.get(d) ?? {
        date: d,
        label: `${day} ${(monthShort[mIdx] ?? "").toUpperCase()}`,
        income: 0,
        expense: 0,
      };
      if (tx.kind === "income") entry.income += tx.amount_cents / 100;
      else entry.expense += tx.amount_cents / 100;
      map.set(d, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [transactions]);

  if (authLoading || !userContext) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] text-sm text-[#5f726a]">
        Carregando evolução financeira...
      </div>
    );
  }

  return (
    <div className="app-shell">
      {menu && <button className="sidebar-overlay" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? "is-open" : ""}`}>
        <Link className="brand" to="/">
          <span className="brand-mark">
            <Leaf size={22} strokeWidth={2.2} />
          </span>
          melhorano<span className="brand-dot">.</span>
        </Link>
        <div className="workspace-label">SEU ESPAÇO FINANCEIRO</div>
        <nav aria-label="Navegação principal">
          <Link to="/" className="nav-item" onClick={() => setMenu(false)}>
            <LayoutDashboard size={19} /> Visão geral
          </Link>
          <Link to="/evolucao" className="nav-item active" onClick={() => setMenu(false)}>
            <BarChart3 size={19} /> Evolução financeira
            <span className="active-dot" />
          </Link>
          <Link to="/contas" className="nav-item" onClick={() => setMenu(false)}>
            <Wallet size={19} /> Contas e carteiras
          </Link>
          <Link to="/cartoes" className="nav-item" onClick={() => setMenu(false)}>
            <CreditCard size={19} /> Cartões e parcelas
          </Link>
          <Link to="/compromissos" className="nav-item" onClick={() => setMenu(false)}>
            <CalendarClock size={19} /> Planejamento
          </Link>
          <Link to="/metas" className="nav-item" onClick={() => setMenu(false)}>
            <Target size={19} /> Metas
          </Link>
          <Link to="/configuracoes" className="nav-item" onClick={() => setMenu(false)}>
            <Settings size={19} /> Configurações
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              await navigate({ to: "/login" });
            }}
            className="help-link w-full text-left"
          >
            <LogOut size={18} /> Sair da conta
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button icon-button" aria-label="Abrir navegação" onClick={() => setMenu(!menu)}>
              {menu ? <X size={21} /> : <Menu size={21} />}
            </button>
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5f726a] hover:text-[#143529]">
              <ArrowLeft size={14} /> Voltar ao painel
            </Link>
          </div>
          <div className="topbar-right">
            <span className="year-tag">
              <CalendarDays size={13} /> {range.label}
            </span>
          </div>
        </header>

        <main className="space-y-6">
          <section className="page-heading">
            <div>
              <div className="eyebrow">ANÁLISE DETALHADA</div>
              <h1>
                Evolução financeira<span>.</span>
              </h1>
              <p>Compare meses, identifique tendências e acompanhe seu resultado.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["current_month", "Mês atual"],
                  ["previous_month", "Mês anterior"],
                  ["last_3_months", "3 meses"],
                  ["last_6_months", "6 meses"],
                  ["current_year", "Ano atual"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    preset === key
                      ? "border-[#143529] bg-[#143529] text-white"
                      : "border-[#d6e0dc] bg-white text-[#143529] hover:bg-[#f6f8f7]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {dataLoading ? (
            <div className="card p-8 text-center text-sm text-[#5f726a]">Carregando dados do período...</div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="card p-5">
                  <span className="text-xs text-[#5f726a]">Receitas do período</span>
                  <strong className="mt-1 block text-xl font-bold text-emerald-700">{formatBRL(summary.incomeCents)}</strong>
                </div>
                <div className="card p-5">
                  <span className="text-xs text-[#5f726a]">Despesas do período</span>
                  <strong className="mt-1 block text-xl font-bold text-[#d96b43]">{formatBRL(summary.expenseCents)}</strong>
                </div>
                <div className="card p-5">
                  <span className="text-xs text-[#5f726a]">Resultado do período</span>
                  <strong className={`mt-1 block text-xl font-bold ${summary.savingsCents < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {formatBRL(summary.savingsCents)}
                  </strong>
                </div>
                <div className="card p-5">
                  <span className="text-xs text-[#5f726a]">Taxa de economia</span>
                  <strong className={`mt-1 block text-xl font-bold ${summary.savingsRatePercent < 0 ? "text-red-600" : "text-[#143529]"}`}>
                    {summary.incomeCents > 0 ? `${summary.savingsRatePercent}%` : "—"}
                  </strong>
                </div>
              </div>

              <section className="card p-6">
                <div className="section-heading">
                  <div>
                    <h2>Comparação entre meses</h2>
                    <p className="inline-flex items-center gap-1">
                      Receitas e despesas agrupadas mês a mês.{" "}
                      <InfoTip text="As despesas são apresentadas conforme a data em que foram pagas. Por isso, uma compra realizada no cartão pode aparecer neste gráfico somente no mês em que a fatura for paga." />
                    </p>
                  </div>
                </div>
                <div className="mt-4 h-64 w-full">
                  {monthlyComparison.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyComparison} barGap={6} barCategoryGap="28%">
                        <CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false} />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#143529", fontSize: 12, fontWeight: 600 }} />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          width={58}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                          tickFormatter={(v: number) => (v >= 1000 ? `R$ ${(v / 1000).toFixed(1)}k` : `R$ ${v}`)}
                        />
                        <Tooltip formatter={(value: number, name: string) => [formatBRL(Math.round(value * 100)), name]} />
                        <Bar isAnimationActive={false} dataKey="income" name="Receitas" fill="var(--chart-income)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                        <Bar isAnimationActive={false} dataKey="expense" name="Despesas" fill="var(--chart-expense)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-[#5f726a]">
                      Nenhuma movimentação encontrada para este período.
                    </div>
                  )}
                </div>
              </section>

              <section className="card p-6">
                <div className="section-heading">
                  <div>
                    <h2>Evolução diária</h2>
                    <p>Todos os dias com movimentação no período selecionado.</p>
                  </div>
                </div>
                <div className="mt-4 h-64 w-full overflow-x-auto">
                  {dailySeries.length > 0 ? (
                    <div className="h-full" style={{ minWidth: dailySeries.length > 6 ? `${dailySeries.length * 64}px` : "100%" }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={dailySeries} barGap={6} barCategoryGap="30%">
                          <CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false} />
                          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#143529", fontSize: 11, fontWeight: 600 }} />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            width={58}
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                            tickFormatter={(v: number) => (v >= 1000 ? `R$ ${(v / 1000).toFixed(1)}k` : `R$ ${v}`)}
                          />
                          <Tooltip formatter={(value: number, name: string) => [formatBRL(Math.round(value * 100)), name]} />
                          <Bar isAnimationActive={false} dataKey="income" name="Receitas" fill="var(--chart-income)" radius={[6, 6, 0, 0]} maxBarSize={24} />
                          <Bar isAnimationActive={false} dataKey="expense" name="Despesas" fill="var(--chart-expense)" radius={[6, 6, 0, 0]} maxBarSize={24} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-[#5f726a]">
                      Sem lançamentos diários no período.
                    </div>
                  )}
                </div>
              </section>

              <section className="card p-6">
                <h2 className="text-base font-bold text-[#143529]">Histórico mensal</h2>
                <div className="mt-4 space-y-2">
                  {monthlyComparison.length === 0 ? (
                    <p className="text-sm text-[#5f726a]">Nenhum mês com movimentações.</p>
                  ) : (
                    monthlyComparison.map((m) => (
                      <div key={m.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eef2f0] px-4 py-3 text-sm">
                        <strong className="text-[#143529]">{m.label}</strong>
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          <span className="text-emerald-700">Entrou: <strong>{formatBRL(m.incomeCents)}</strong></span>
                          <span className="text-[#d96b43]">Saiu: <strong>{formatBRL(m.expenseCents)}</strong></span>
                          <span className={`font-bold ${m.netCents < 0 ? "text-red-600" : "text-emerald-700"}`}>
                            Resultado: {formatBRL(m.netCents)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
