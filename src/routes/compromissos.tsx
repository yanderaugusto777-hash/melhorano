import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Plus,
  Repeat,
  Settings,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import { fetchAccountsWithBalances } from "@/services/accounts.service";
import {
  cancelCommitment,
  createCommitment,
  fetchCommitmentsData,
  generateNextOccurrenceIfNeeded,
  confirmCommitmentOccurrence,
  updateCommitment,
  type CommitmentDirection,
  type CommitmentFrequency,
  type CommitmentOccurrenceRecord,
  type CommitmentType,
} from "@/services/commitments.service";
import { InfoTip } from "@/components/InfoTip";
import {
  computeNextMonthlyOccurrenceISO,
  formatBRL,
  parseBRLToCents,
  summarizeCommitments,
} from "@/domain/finance";

export const Route = createFileRoute("/compromissos")({
  head: () => ({
    meta: [{ title: "Compromissos — Melhorano" }],
  }),
  component: CompromissosPage,
});

function CompromissosPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCommId, setEditingCommId] = useState<string | null>(null);
  const [editDueDay, setEditDueDay] = useState("5");
  const [direction, setDirection] = useState<CommitmentDirection>("expense");
  const [desc, setDesc] = useState("");
  const [cType, setCType] = useState<CommitmentType>("recurring");
  const [freq, setFreq] = useState<CommitmentFrequency>("monthly");
  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState("1");
  const [firstDueDate, setFirstDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cError, setCError] = useState<string | null>(null);
  const [cSaving, setCSaving] = useState(false);

  const [payOcc, setPayOcc] = useState<{ occ: CommitmentOccurrenceRecord; title: string; direction: CommitmentDirection } | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payError, setPayError] = useState<string | null>(null);
  const [paySaving, setPaySaving] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<{ id: string; description: string } | null>(null);
  const [cancelSaving, setCancelSaving] = useState(false);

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

  const { data, isLoading: dataLoading } = useQuery({
    queryKey: ["commitments-data", workspaceId],
    queryFn: () => fetchCommitmentsData(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const { data: accountsData } = useQuery({
    queryKey: ["accounts-with-balances", workspaceId],
    queryFn: () => fetchAccountsWithBalances(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const commitments = data?.commitments ?? [];
  const occurrences = data?.occurrences ?? [];
  const cardPlans = data?.cardPlans ?? [];
  const pendingCardInstallments = data?.pendingCardInstallments ?? [];
  const activeAccounts = (accountsData?.accounts ?? []).filter((a) => a.is_active);

  const todayISO = new Date().toISOString().slice(0, 10);
  const combinedForSummary = [
    ...occurrences.map((o) => ({ due_date: o.due_date, amount_cents: o.amount_cents, status: o.status })),
    ...pendingCardInstallments.map((i) => ({
      due_date: i.due_date,
      amount_cents: i.amount_cents,
      status: i.status as "pending" | "paid" | "canceled",
    })),
  ];
  const summary = summarizeCommitments(combinedForSummary, todayISO);

  const commById = new Map(commitments.map((c) => [c.id, c]));
  const pendingOccs = occurrences.filter((o) => o.status === "pending");
  const paidOccs = occurrences.filter((o) => o.status === "paid").slice(0, 8);

  async function handleCreateCommitment(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    setCError(null);
    const amountCents = parseBRLToCents(amount);
    if (amountCents <= 0) {
      setCError("Informe um valor maior que zero.");
      return;
    }

    setCSaving(true);
    try {
      if (editingCommId) {
        await updateCommitment(editingCommId, {
          description: desc,
          amount_cents: amountCents,
          frequency: freq,
          due_day: Math.min(31, Math.max(1, Number(editDueDay) || 1)),
          account_id: payAccountId || null,
        });
      } else {
        const count = cType === "debt" ? Math.max(1, Number(installments) || 1) : 1;
        const resolvedFirstDueDate =
          direction === "income" && freq === "monthly"
            ? computeNextMonthlyOccurrenceISO(Number(editDueDay) || 1)
            : firstDueDate;
        await createCommitment({
          workspace_id: workspaceId,
          description: desc,
          direction,
          commitment_type: cType,
          frequency: cType === "debt" ? "monthly" : cType === "one_time" ? "one_time" : freq,
          amount_cents: amountCents,
          total_amount_cents: cType === "debt" ? amountCents * count : null,
          first_due_date: resolvedFirstDueDate,
          total_installments: count,
          account_id: payAccountId || null,
        });
      }
      setEditingCommId(null);
      setDesc("");
      setAmount("");
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["commitments-data", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
      ]);
      toast.success(editingCommId ? "Planejamento atualizado com sucesso." : "Planejamento cadastrado com sucesso.");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err && typeof (err as { message: unknown }).message === "string"
            ? (err as { message: string }).message
            : "Erro ao cadastrar compromisso.";
      setCError(msg);
    } finally {
      setCSaving(false);
    }
  }

  async function handlePayOccurrence(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !payOcc) return;
    setPayError(null);
    setPaySaving(true);
    try {
      const parsedAmount = payAmount ? parseBRLToCents(payAmount) : payOcc.occ.amount_cents;
      await confirmCommitmentOccurrence({
        occurrence_id: payOcc.occ.id,
        account_id: payAccountId || null,
        amount_cents: parsedAmount > 0 ? parsedAmount : payOcc.occ.amount_cents,
      });
      const comm = commById.get(payOcc.occ.commitment_id);
      if (comm && comm.commitment_type === "recurring") {
        await generateNextOccurrenceIfNeeded(workspaceId, comm, payOcc.occ.due_date);
      }
      setPayOcc(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["commitments-data", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["evolucao-transactions", workspaceId] }),
      ]);
      toast.success("Pagamento registrado com sucesso.");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err && typeof (err as { message: unknown }).message === "string"
            ? (err as { message: string }).message
            : "Erro ao registrar pagamento.";
      setPayError(msg);
    } finally {
      setPaySaving(false);
    }
  }

  useEffect(() => {
    if ((!modalOpen && !payOcc && !cancelTarget) || cSaving || paySaving || cancelSaving) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalOpen(false);
        setPayOcc(null);
        setCancelTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, payOcc, cancelTarget, cSaving, paySaving, cancelSaving]);

  return (
    <div className="app-shell">
      {menu && <button className="sidebar-overlay" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? "is-open" : ""}`}>
        <div className="mb-3 flex items-center justify-between md:hidden">
          <span className="eyebrow">Navegação</span>
          <button type="button" className="menu-close rounded-lg p-1.5 text-[#5f726a] hover:bg-[#eef2f0] hover:text-[#143529]" aria-label="Fechar navegação" onClick={() => setMenu(false)}>
            <X size={20} />
          </button>
        </div>
        <Link className="brand" to="/" onClick={() => setMenu(false)}>
          <span className="brand-mark">
            <Leaf size={21} strokeWidth={2.2} />
          </span>
          <span>
            melhorano<span className="text-[#2f9e66]">.</span>
          </span>
        </Link>
        <div className="nav-section">SEU ESPAÇO FINANCEIRO</div>
        <nav aria-label="Navegação principal">
          <Link to="/" className="nav-item" onClick={() => setMenu(false)}>
            <LayoutDashboard size={19} /> Visão geral
          </Link>
          <Link to="/evolucao" className="nav-item" onClick={() => setMenu(false)}>
            <BarChart3 size={19} /> Evolução financeira
          </Link>
          <Link to="/contas" className="nav-item" onClick={() => setMenu(false)}>
            <Wallet size={19} /> Contas e carteiras
          </Link>
          <Link to="/cartoes" className="nav-item" onClick={() => setMenu(false)}>
            <CreditCard size={19} /> Cartões e parcelas
          </Link>
          <Link to="/compromissos" className="nav-item active" onClick={() => setMenu(false)}>
            <CalendarClock size={19} /> Planejamento
            <span className="active-dot" />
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
            <button type="button" className="menu-button" aria-label="Abrir navegação" onClick={() => setMenu(true)}>
              <Menu size={22} />
            </button>
            <div className="breadcrumb">Meu espaço &rsaquo; <strong>Planejamento</strong></div>
          </div>
          <div className="topbar-right">
            <div className="year-tag">
              <span /> {new Date().getFullYear()}
            </div>
          </div>
        </header>

        <main>
          <section className="page-heading">
            <div>
              <div className="eyebrow">PLANEJAMENTO FINANCEIRO</div>
              <h1>
                Planejamento<span>.</span>
              </h1>
              <p>
                Cadastre o que acontece todos os meses (salário, aluguel, água, luz, internet, streaming) para não precisar lançar tudo de novo.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingCommId(null);
                  setDirection("income");
                  setCType("recurring");
                  setFreq("monthly");
                  setDesc("");
                  setAmount("");
                  setCError(null);
                  setModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2f9e66] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#268555]"
              >
                <Plus size={16} /> Receita fixa (ex: Salário)
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCommId(null);
                  setDirection("expense");
                  setCType("recurring");
                  setFreq("monthly");
                  setDesc("");
                  setAmount("");
                  setCError(null);
                  setModalOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a]"
              >
                <Plus size={16} /> Despesa fixa (ex: Aluguel)
              </button>
            </div>
          </section>

          <section className="card border-[#dce7e1] bg-[#f8faf9] p-4 text-xs leading-relaxed text-[#4f6159]">
            <strong className="text-[#143529]">Como funciona:</strong> cadastrar seu salário ou contas fixas aqui gera previsões automáticas todo mês <strong>sem alterar seu saldo real</strong>. O saldo só muda quando você clicar em <em>Confirmar recebimento</em> ou <em>Pagar</em>.{" "}
            <span className="text-[#5f726a]">(Ganhos extras como hora extra/freelance e gastos ocasionais devem ser registrados diretamente em Lançamentos.)</span>
          </section>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="card p-4">
              <span className="text-xs text-[#5f726a]">Vencidos</span>
              <strong className={`mt-1 block text-lg font-bold ${summary.overdueCents > 0 ? "text-red-600" : "text-[#143529]"}`}>
                {formatBRL(summary.overdueCents)}
              </strong>
            </div>
            <div className="card p-4">
              <span className="text-xs text-[#5f726a]">Próximos 7 dias</span>
              <strong className="mt-1 block text-lg font-bold text-[#143529]">{formatBRL(summary.next7DaysCents)}</strong>
            </div>
            <div className="card p-4">
              <span className="text-xs text-[#5f726a]">Neste mês</span>
              <strong className="mt-1 block text-lg font-bold text-[#143529]">{formatBRL(summary.thisMonthCents)}</strong>
            </div>
            <div className="card p-4">
              <span className="text-xs text-[#5f726a]">Total comprometido</span>
              <strong className="mt-1 block text-lg font-bold text-[#143529]">{formatBRL(summary.totalRemainingCents)}</strong>
            </div>
          </div>

          {dataLoading ? (
            <div className="card mt-6 p-8 text-center text-sm text-[#5f726a]">Carregando compromissos...</div>
          ) : (
            <div className="mt-6 space-y-6">
              <section className="card p-5">
                <h2 className="text-base font-bold text-[#143529]">Contas recorrentes e dívidas a pagar</h2>
                {pendingOccs.length === 0 ? (
                  <p className="mt-2 text-xs text-[#5f726a]">
                    Nenhum vencimento pendente. Clique em &ldquo;Novo compromisso&rdquo; para cadastrar contas fixas ou dívidas.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-[#eef2f0]">
                    {pendingOccs.map((occ) => {
                      const comm = commById.get(occ.commitment_id);
                      const isOverdue = occ.due_date < todayISO;
                      const isToday = occ.due_date === todayISO;
                      return (
                        <div key={occ.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                          <div>
                            <strong className="text-[#143529]">
                              {comm?.description ?? "Compromisso"}
                              {occ.installment_number ? ` (${occ.installment_number})` : ""}
                            </strong>
                            <small className={`block text-xs ${isOverdue ? "text-red-600 font-medium" : "text-[#5f726a]"}`}>
                              Vence em {occ.due_date} {isOverdue ? "· Vencido" : isToday ? "· Hoje" : ""}
                            </small>
                          </div>
                          <div className="flex items-center gap-2">
                            <strong className="text-[#143529]">{formatBRL(occ.amount_cents)}</strong>
                            <button
                              type="button"
                              onClick={() => {
                                setPayError(null);
                                setPayAccountId(comm?.account_id ?? activeAccounts[0]?.id ?? "");
                                setPayAmount((occ.amount_cents / 100).toFixed(2).replace(".", ","));
                                setPayOcc({
                                  occ,
                                  title: comm?.description ?? "Planejamento",
                                  direction: comm?.direction ?? "expense",
                                });
                              }}
                              className="inline-flex min-h-[44px] items-center rounded-lg bg-[#143529] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4a3a] sm:min-h-0"
                            >
                              {comm?.direction === "income" ? "Confirmar recebimento" : "Pagar"}
                            </button>
                            {comm && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCommId(comm.id);
                                    setDirection(comm.direction ?? "expense");
                                    setCType(comm.commitment_type);
                                    setFreq(comm.frequency);
                                    setDesc(comm.description);
                                    setAmount((comm.amount_cents / 100).toFixed(2).replace(".", ","));
                                    setEditDueDay(String(comm.due_day));
                                    setPayAccountId(comm.account_id ?? "");
                                    setCError(null);
                                    setModalOpen(true);
                                  }}
                                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#d6e0dc] px-3 py-1.5 text-xs text-[#143529] hover:bg-[#f6f8f7] sm:min-h-0"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget({ id: comm.id, description: comm.description })}
                                  className="inline-flex min-h-[44px] items-center rounded-lg border border-[#d6e0dc] px-3 py-1.5 text-xs text-[#5f726a] hover:text-red-600 sm:min-h-0"
                                >
                                  Cancelar
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="card p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[#143529]">
                  Parcelamentos do cartão{" "}
                  <InfoTip text="As parcelas pendentes representam compromissos futuros, e não despesas já pagas." />
                </h2>
                  <Link to="/cartoes" className="text-xs font-semibold text-[#143529] hover:underline">
                    Gerenciar em Cartões →
                  </Link>
                </div>
                {cardPlans.length === 0 ? (
                  <p className="mt-2 text-xs text-[#5f726a]">Nenhuma compra parcelada no cartão.</p>
                ) : (
                  <div className="mt-3 divide-y divide-[#eef2f0]">
                    {cardPlans.map((plan) => (
                      <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                        <div>
                          <strong className="text-[#143529]">{plan.description}</strong>
                          <small className="block text-xs text-[#5f726a]">
                            {plan.paid_count}/{plan.total_installments} pagas
                            {plan.next_due_date ? ` · Próximo: ${plan.next_due_date}` : " · Quitado"}
                          </small>
                        </div>
                        <div className="text-right">
                          <span className="block text-xs text-[#5f726a]">Restante</span>
                          <strong className="text-[#143529]">{formatBRL(plan.remaining_cents)}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {paidOccs.length > 0 && (
                <section className="card p-5">
                  <h2 className="text-base font-bold text-[#143529]">Pagamentos recentes</h2>
                  <div className="mt-3 divide-y divide-[#eef2f0]">
                    {paidOccs.map((occ) => {
                      const comm = commById.get(occ.commitment_id);
                      return (
                        <div key={occ.id} className="flex items-center justify-between py-2.5 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#5f726a]">
                            <CheckCircle2 size={14} className="text-emerald-700" />
                            <strong className="text-[#143529]">{comm?.description ?? "Compromisso"}</strong> · pago em {occ.paid_at}
                          </span>
                          <strong className="text-emerald-700">{formatBRL(occ.amount_cents)}</strong>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-commitment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!cSaving) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="new-commitment-title" className="text-lg font-bold text-[#143529]">
                {editingCommId
                  ? "Editar planejamento"
                  : direction === "income"
                    ? "Nova receita fixa"
                    : "Nova despesa fixa"}
              </h2>
              <button type="button" aria-label="Fechar modal" onClick={() => setModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            {cError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cError}</div>}
            <form onSubmit={handleCreateCommitment} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Natureza</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDirection("expense")}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      direction === "expense"
                        ? "border-[#143529] bg-[#143529] text-white"
                        : "border-[#d6e0dc] bg-white text-[#5f726a]"
                    }`}
                  >
                    Despesa prevista
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDirection("income");
                      setCType("recurring");
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      direction === "income"
                        ? "border-[#2f9e66] bg-[#2f9e66] text-white"
                        : "border-[#d6e0dc] bg-white text-[#5f726a]"
                    }`}
                  >
                    Renda prevista
                  </button>
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-[#5f726a]">
                  Sugestões rápidas (clique para preencher):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(direction === "income"
                    ? ["Salário", "Aposentadoria", "Aluguel recebido", "Pensão", "Renda recorrente"]
                    : ["Aluguel", "Água", "Energia", "Internet", "Financiamento", "Streaming", "Academia", "Telefone", "Escola"]
                  ).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setDesc(item)}
                      className="rounded-full border border-[#d6e0dc] bg-[#f8faf9] px-2.5 py-1 text-[11px] font-medium text-[#143529] hover:border-[#2f9e66] hover:bg-emerald-50"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
              {direction === "expense" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Tipo</label>
                  <select
                    value={cType}
                    onChange={(e) => setCType(e.target.value as CommitmentType)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="recurring">Despesa recorrente (aluguel, internet, assinatura)</option>
                    <option value="debt">Dívida ou financiamento parcelado</option>
                    <option value="one_time">Pagamento único</option>
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Descrição</label>
                <input
                  type="text"
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder={
                    direction === "income"
                      ? "Ex: Salário, Aposentadoria, Aluguel recebido"
                      : "Ex: Aluguel, Internet, Financiamento"
                  }
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">
                    {direction === "income" ? "Valor previsto (R$)" : "Valor (R$)"}
                  </label>
                  <input
                    type="text"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">
                    {direction === "income" && freq === "monthly"
                      ? "Dia previsto de recebimento"
                      : direction === "income"
                        ? "Primeiro recebimento"
                        : "Primeiro vencimento"}
                  </label>
                  {direction === "income" && freq === "monthly" ? (
                    <div>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        required
                        value={editDueDay}
                        onChange={(e) => setEditDueDay(e.target.value)}
                        className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                      />
                      <span className="mt-1 block text-[11px] text-[#5f726a]">
                        Receber todo dia {Math.min(31, Math.max(1, Number(editDueDay) || 1))}
                      </span>
                    </div>
                  ) : (
                    <input
                      type="date"
                      required
                      value={firstDueDate}
                      onChange={(e) => setFirstDueDate(e.target.value)}
                      className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                    />
                  )}
                </div>
              </div>
              {(direction === "income" || cType === "recurring") && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Frequência</label>
                  <select
                    value={freq}
                    onChange={(e) => setFreq(e.target.value as CommitmentFrequency)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="monthly">Todo mês (mensal)</option>
                    <option value="weekly">Toda semana (semanal)</option>
                    <option value="yearly">Todo ano (anual)</option>
                  </select>
                </div>
              )}
              {activeAccounts.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">
                    {direction === "income" ? "Conta de recebimento (opcional)" : "Conta de pagamento (opcional)"}
                  </label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="">Sem conta vinculada</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {cType === "debt" && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Quantidade de parcelas</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={installments}
                    onChange={(e) => setInstallments(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={cSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {cSaving ? "Salvando..." : "Salvar compromisso"}
              </button>
            </form>
          </div>
        </div>
      )}

      {payOcc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-commitment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!paySaving) setPayOcc(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="pay-commitment-title" className="text-lg font-bold text-[#143529]">
                {payOcc.direction === "income" ? "Confirmar recebimento" : "Registrar pagamento"}
              </h2>
              <button type="button" aria-label="Fechar modal" onClick={() => setPayOcc(null)}>
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#5f726a]">
              <strong className="text-[#143529]">{payOcc.title}</strong> · {formatBRL(payOcc.occ.amount_cents)}
            </p>
            {payError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{payError}</div>}
            <form onSubmit={handlePayOccurrence} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Valor confirmado (R$)</label>
                <input
                  type="text"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">
                  {payOcc.direction === "income" ? "Data do recebimento" : "Data do pagamento"}
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              {activeAccounts.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Conta de pagamento (opcional)</label>
                  <select
                    value={payAccountId}
                    onChange={(e) => setPayAccountId(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="">Sem conta vinculada</option>
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button
                type="submit"
                disabled={paySaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {paySaving ? "Registrando..." : "Confirmar pagamento"}
              </button>
            </form>
          </div>
        </div>
      )}

      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-commitment-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!cancelSaving) setCancelTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 id="cancel-commitment-title" className="text-lg font-bold text-[#143529]">Cancelar compromisso?</h2>
              <button type="button" aria-label="Fechar modal" onClick={() => !cancelSaving && setCancelTarget(null)}>
                <X size={20} />
              </button>
            </div>
            <p className="mt-2 text-sm text-[#5f726a]">
              As ocorrências futuras pendentes de <strong className="text-[#143529]">"{cancelTarget.description}"</strong> serão
              canceladas. Pagamentos já realizados permanecem preservados no histórico.
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={cancelSaving}
                onClick={() => setCancelTarget(null)}
                className="min-h-[44px] rounded-xl border border-[#d6e0dc] px-4 py-2 text-sm font-medium text-[#5f726a] hover:text-[#143529] disabled:opacity-60 sm:min-h-0"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={cancelSaving}
                onClick={async () => {
                  if (cancelSaving) return;
                  setCancelSaving(true);
                  try {
                    await cancelCommitment(cancelTarget.id);
                    await Promise.all([
                      queryClient.invalidateQueries({ queryKey: ["commitments-data", workspaceId] }),
                      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
                    ]);
                    toast.success("Compromisso cancelado.");
                    setCancelTarget(null);
                  } finally {
                    setCancelSaving(false);
                  }
                }}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 sm:min-h-0"
              >
                {cancelSaving ? "Cancelando..." : "Confirmar cancelamento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
