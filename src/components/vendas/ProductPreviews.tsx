import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";

export function HeroDashboardPreview() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#e3e9e6] bg-[#f6f8f7] shadow-[0_24px_60px_-15px_rgba(20,53,41,0.14)]">
      {/* Top window bar */}
      <div className="flex items-center justify-between border-b border-[#e3e9e6] bg-white px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#dce4e0]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#dce4e0]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#dce4e0]" />
        </div>
        <span className="text-[11px] font-medium tracking-wide text-[#5f726a]">
          melhorano.pages.dev
        </span>
        <div className="w-10" />
      </div>

      {/* App content */}
      <div className="p-4 sm:p-6">
        {/* Header row */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5f726a]">
              Visão Geral
            </p>
            <h3 className="text-base font-bold text-[#143529] sm:text-lg">
              Resumo Financeiro
            </h3>
          </div>
          <span className="rounded-lg border border-[#e3e9e6] bg-white px-3 py-1 text-xs font-medium text-[#143529]">
            Mês atual
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#143529]/10 bg-[#143529] p-4 text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-100/80">Saldo em contas</span>
              <Wallet size={15} className="text-emerald-300" />
            </div>
            <p className="mt-2 text-xl font-bold tracking-tight">R$ 8.450,00</p>
            <p className="mt-1 text-[11px] text-emerald-200/80">3 contas organizadas</p>
          </div>

          <div className="rounded-xl border border-[#e3e9e6] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5f726a]">Receitas</span>
              <ArrowDownLeft size={15} className="text-emerald-600" />
            </div>
            <p className="mt-2 text-xl font-bold tracking-tight text-[#143529]">R$ 6.800,00</p>
            <p className="mt-1 text-[11px] text-emerald-700">Entradas registradas</p>
          </div>

          <div className="rounded-xl border border-[#e3e9e6] bg-white p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#5f726a]">Despesas</span>
              <ArrowUpRight size={15} className="text-[#5f726a]" />
            </div>
            <p className="mt-2 text-xl font-bold tracking-tight text-[#143529]">R$ 4.120,00</p>
            <p className="mt-1 text-[11px] text-[#5f726a]">Saídas no período</p>
          </div>
        </div>

        {/* Lower grid */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#e3e9e6] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#143529]">Cartões de crédito</span>
              <CreditCard size={14} className="text-[#5f726a]" />
            </div>
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#143529]">Cartão Principal</span>
                  <span className="font-semibold text-[#143529]">R$ 1.420,00</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e3e9e6]">
                  <div className="h-full w-[38%] rounded-full bg-emerald-600" />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#143529]">Cartão Casa</span>
                  <span className="font-semibold text-[#143529]">R$ 640,00</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e3e9e6]">
                  <div className="h-full w-[22%] rounded-full bg-[#143529]" />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#e3e9e6] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#143529]">Próximos compromissos</span>
              <CalendarClock size={14} className="text-[#5f726a]" />
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between rounded-lg bg-[#f6f8f7] px-2.5 py-1.5">
                <span className="font-medium text-[#143529]">Aluguel</span>
                <span className="font-semibold text-[#143529]">R$ 1.850,00</span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#f6f8f7] px-2.5 py-1.5">
                <span className="font-medium text-[#143529]">Energia elétrica</span>
                <span className="font-semibold text-[#143529]">R$ 210,00</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FeaturePreview({
  type,
}: {
  type: "movimentacoes" | "contas" | "cartoes" | "compromissos" | "metas" | "evolucao";
}) {
  if (type === "movimentacoes") {
    return (
      <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
            Movimentações recentes
          </span>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
            Organizado por categoria
          </span>
        </div>
        <div className="space-y-2.5 text-sm">
          {[
            { label: "Salário mensal", cat: "Receita", val: "+ R$ 5.400,00", positive: true },
            { label: "Supermercado", cat: "Alimentação", val: "- R$ 482,50", positive: false },
            { label: "Internet residencial", cat: "Casa", val: "- R$ 119,90", positive: false },
          ].map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-xl border border-[#e3e9e6]/70 bg-[#f8faf9] px-3.5 py-2.5"
            >
              <div>
                <p className="font-medium text-[#143529]">{item.label}</p>
                <p className="text-xs text-[#5f726a]">{item.cat}</p>
              </div>
              <span
                className={`font-semibold ${
                  item.positive ? "text-emerald-700" : "text-[#143529]"
                }`}
              >
                {item.val}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "contas") {
    return (
      <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
            Contas e carteiras
          </span>
          <Landmark size={16} className="text-[#143529]" />
        </div>
        <div className="space-y-2.5">
          {[
            { name: "Conta Corrente", balance: "R$ 4.250,00" },
            { name: "Reserva / Poupança", balance: "R$ 3.800,00" },
            { name: "Carteira", balance: "R$ 400,00" },
          ].map((acc) => (
            <div
              key={acc.name}
              className="flex items-center justify-between rounded-xl border border-[#e3e9e6]/70 bg-[#f8faf9] px-3.5 py-3"
            >
              <span className="text-sm font-medium text-[#143529]">{acc.name}</span>
              <span className="text-sm font-bold text-[#143529]">{acc.balance}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "cartoes") {
    return (
      <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
            Faturas e parcelamentos
          </span>
          <CreditCard size={16} className="text-[#143529]" />
        </div>
        <div className="rounded-xl bg-[#143529] p-4 text-white">
          <div className="flex items-center justify-between text-xs text-emerald-100/80">
            <span>Fatura atual</span>
            <span>Fecha dia 10</span>
          </div>
          <p className="mt-1.5 text-2xl font-bold">R$ 1.420,00</p>
          <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2.5 text-xs text-emerald-100/90">
            <span>3 compras parceladas</span>
            <span>Limite acompanhado</span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "compromissos") {
    return (
      <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
            Compromissos do mês
          </span>
          <CalendarClock size={16} className="text-[#143529]" />
        </div>
        <div className="space-y-2.5 text-sm">
          {[
            { name: "Aluguel", due: "Vence dia 05", status: "Pago", done: true },
            { name: "Plano de saúde", due: "Vence dia 15", status: "Pendente", done: false },
            { name: "Escola", due: "Vence dia 20", status: "Agendado", done: false },
          ].map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between rounded-xl border border-[#e3e9e6]/70 bg-[#f8faf9] px-3.5 py-2.5"
            >
              <div>
                <p className="font-medium text-[#143529]">{item.name}</p>
                <p className="text-xs text-[#5f726a]">{item.due}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  item.done
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-[#e3e9e6]/60 text-[#143529]"
                }`}
              >
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === "metas") {
    return (
      <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
            Metas financeiras
          </span>
          <Target size={16} className="text-[#143529]" />
        </div>
        <div className="space-y-4">
          {[
            { title: "Reserva de emergência", current: "R$ 6.500", target: "R$ 10.000", pct: 65 },
            { title: "Viagem em família", current: "R$ 2.400", target: "R$ 5.000", pct: 48 },
          ].map((goal) => (
            <div key={goal.title}>
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[#143529]">{goal.title}</span>
                <span className="text-[#5f726a]">
                  {goal.current} / {goal.target}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e3e9e6]">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${goal.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-[#e3e9e6] bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#5f726a]">
          Evolução financeira
        </span>
        <TrendingUp size={16} className="text-emerald-600" />
      </div>
      <div className="flex h-32 items-end gap-2.5 pt-2">
        {[42, 48, 45, 58, 66, 78].map((h, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <div
              className={`w-full rounded-t-md ${
                i === 5 ? "bg-emerald-600" : "bg-[#143529]/20"
              }`}
              style={{ height: `${h}%` }}
            />
            <span className="text-[10px] text-[#5f726a]">M{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
