import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { InfoTip } from "@/components/InfoTip";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  CreditCard,
  Eye,
  EyeOff,
  Flag,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Pencil,
  PiggyBank,
  Loader2,
  Plus,
  Search,
  Settings,
  Sparkles,
  Target,
  Trash2,
  Trophy,
  Wallet,
  X,
} from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import {
  createTransaction,
  deleteTransaction,
  fetchDashboardSnapshot,
  updateTransaction,
  type TransactionRecord,
} from "@/services/finance.service";
import { formatBRL, parseBRLToCents, calculateProgressPercent } from "@/domain/finance";
import { getServerNowDate, isLicenseActive } from "@/types/database";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { month?: number; year?: number } => ({
    ...(typeof search["month"] === "number" ? { month: search["month"] } : {}),
    ...(typeof search["year"] === "number" ? { year: search["year"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Melhorano — Seu panorama financeiro" },
      { name: "description", content: "Seu dinheiro com mais clareza. Acompanhe seu saldo, evolução financeira, pagamentos e metas no Melhorano." },
      { property: "og:title", content: "Melhorano — Seu panorama financeiro" },
      { property: "og:description", content: "Mais clareza hoje. Mais tranquilidade amanhã." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const months = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

function Dashboard() {
  const navigate = useNavigate();
  const routeNavigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const search = Route.useSearch();

  const [visible, setVisible] = useState(true);
  const [menu, setMenu] = useState(false);
  const [ready, setReady] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionRecord | null>(null);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState("");
  const [txKindFilter, setTxKindFilter] = useState<"all" | "income" | "expense">("all");

  // Form state for new transaction
  const [txKind, setTxKind] = useState<"income" | "expense">("expense");
  const [txDescription, setTxDescription] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txStatus, setTxStatus] = useState<"paid" | "pending">("paid");
  const [txAccountId, setTxAccountId] = useState<string>("");
  const [txError, setTxError] = useState<string | null>(null);
  const [txSaving, setTxSaving] = useState(false);

  useEffect(() => setReady(true), []);

  const currentYear = search.year ?? new Date().getFullYear();
  const month = Math.min(11, Math.max(0, Math.floor(search.month ?? new Date().getMonth())));
  const monthName = months[month] ?? "Janeiro";

  const {
    data: userContext,
    isLoading: authLoading,
    error: authError,
  } = useQuery({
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

  const {
    data: snapshot,
    isLoading: dataLoading,
    error: dataError,
  } = useQuery({
    queryKey: ["dashboard-snapshot", workspaceId, currentYear, month],
    queryFn: () => fetchDashboardSnapshot(workspaceId!, currentYear, month),
    enabled: Boolean(workspaceId),
  });

  const display = (cents: number) => (visible ? formatBRL(cents) : "R$ •••••");

  const last7Days = snapshot?.last7Days ?? {
    days: [],
    incomeCents: 0,
    expenseCents: 0,
    netCents: 0,
    hasActivity: false,
  };
  const chartData = useMemo(
    () => (last7Days.hasActivity ? last7Days.days : []),
    [last7Days.hasActivity, last7Days.days]
  );

  function openCreateModal() {
    setEditingTx(null);
    setTxKind("expense");
    setTxDescription("");
    setTxAmount("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxStatus("paid");
    setTxAccountId(snapshot?.accounts[0]?.id ?? "");
    setTxError(null);
    setModalOpen(true);
  }

  function openEditModal(tx: TransactionRecord) {
    setEditingTx(tx);
    setTxKind(tx.kind);
    setTxDescription(tx.description);
    setTxAmount((tx.amount_cents / 100).toFixed(2).replace(".", ","));
    setTxDate(tx.competence_date);
    setTxStatus(tx.status === "pending" ? "pending" : "paid");
    setTxAccountId(tx.account_id ?? "");
    setTxError(null);
    setModalOpen(true);
  }

  async function handleSaveTransaction(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !userContext?.userId) return;
    setTxError(null);

    const amountCents = parseBRLToCents(txAmount);
    if (amountCents <= 0) {
      setTxError("Informe um valor maior que zero.");
      return;
    }

    setTxSaving(true);
    try {
      if (editingTx) {
        await updateTransaction(editingTx.id, {
          kind: txKind,
          description: txDescription.trim(),
          amount_cents: amountCents,
          competence_date: txDate,
          due_date: txStatus === "pending" ? txDate : null,
          status: txStatus,
          account_id: txAccountId || null,
        });
      } else {
        await createTransaction({
          workspace_id: workspaceId,
          created_by: userContext.userId,
          kind: txKind,
          description: txDescription.trim(),
          amount_cents: amountCents,
          competence_date: txDate,
          due_date: txStatus === "pending" ? txDate : null,
          status: txStatus,
          account_id: txAccountId || null,
        });
      }
      setTxDescription("");
      setTxAmount("");
      setEditingTx(null);
      setModalOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["evolucao-transactions", workspaceId] }),
      ]);
      toast.success(editingTx ? "Lançamento atualizado com sucesso." : "Lançamento salvo com sucesso.");
    } catch (err) {
      setTxError(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar. Verifique se sua licença está ativa."
      );
    } finally {
      setTxSaving(false);
    }
  }

  useEffect(() => {
    if (!deletingTx || deleteSaving) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDeletingTx(null);
      toast.success("Lançamento excluído com sucesso.");
        setDeleteError(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deletingTx, deleteSaving]);

  function handleDeleteTransaction(tx: TransactionRecord) {
    if (!workspaceId) return;
    setDeleteError(null);
    setDeletingTx(tx);
  }

  async function confirmDeleteTransaction() {
    if (!workspaceId || !deletingTx || deleteSaving) return;
    setDeleteSaving(true);
    setDeleteError(null);
    try {
      await deleteTransaction(deletingTx.id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["evolucao-transactions", workspaceId] }),
      ]);
      toast.success(editingTx ? "Lançamento atualizado com sucesso." : "Lançamento salvo com sucesso.");
      setDeletingTx(null);
      toast.success("Lançamento excluído com sucesso.");
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Não foi possível excluir o lançamento."
      );
    } finally {
      setDeleteSaving(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    queryClient.clear();
    await navigate({ to: "/login" });
  }

  if (authLoading || (!userContext && !authError)) {
    return (
      <div className="app-shell">
        <aside className="sidebar" aria-hidden="true">
          <div className="brand">
            <span className="brand-badge">
              <Leaf size={22} strokeWidth={2.2} />
            </span>
            melhorano<span className="brand-dot">.</span>
          </div>
          <div className="workspace-label">SEU ESPAÇO FINANCEIRO</div>
          <div className="mt-4 space-y-2">
            <div className="h-9 rounded-xl bg-[#eef2f0] animate-pulse" />
            <div className="h-9 rounded-xl bg-[#eef2f0] animate-pulse" />
            <div className="h-9 rounded-xl bg-[#eef2f0] animate-pulse" />
            <div className="h-9 rounded-xl bg-[#eef2f0] animate-pulse" />
          </div>
        </aside>
        <div className="main-shell">
          <header className="topbar">
            <div className="topbar-left">
              <div className="h-4 w-28 rounded bg-[#eef2f0] animate-pulse" />
            </div>
            <div className="topbar-right">
              <div className="h-8 w-8 rounded-full bg-[#eef2f0] animate-pulse" />
            </div>
          </header>
          <main aria-label="Carregando seu panorama financeiro">
            <section className="page-heading">
              <div>
                <div className="eyebrow">CLAREZA PARA SEGUIR EM FRENTE</div>
                <h1>
                  Seu panorama financeiro<span>.</span>
                </h1>
                <p>Preparando seu espaço financeiro...</p>
              </div>
            </section>
            <section className="summary-grid">
              <div className="balance-card">
                <div className="h-4 w-28 rounded bg-white/20 animate-pulse" />
                <div className="mt-4 h-9 w-44 rounded bg-white/25 animate-pulse" />
                <div className="mt-4 h-4 w-36 rounded bg-white/15 animate-pulse" />
              </div>
              <div className="metric-card">
                <div className="h-4 w-24 rounded bg-[#eef2f0] animate-pulse" />
                <div className="mt-4 h-7 w-28 rounded bg-[#eef2f0] animate-pulse" />
              </div>
              <div className="metric-card">
                <div className="h-4 w-24 rounded bg-[#eef2f0] animate-pulse" />
                <div className="mt-4 h-7 w-28 rounded bg-[#eef2f0] animate-pulse" />
              </div>
              <div className="metric-card savings">
                <div className="h-4 w-24 rounded bg-[#eef2f0] animate-pulse" />
                <div className="mt-4 h-7 w-28 rounded bg-[#eef2f0] animate-pulse" />
              </div>
            </section>
          </main>
        </div>
      </div>
    );
  }

  if (authError || dataError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4">
        <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center">
          <h2 className="text-lg font-semibold text-[#143529]">Erro ao carregar dados</h2>
          <p className="mt-2 text-sm text-[#5f726a]">
            {(authError || dataError) instanceof Error
              ? (authError || dataError)?.message
              : "Tente novamente em instantes."}
          </p>
        </div>
      </div>
    );
  }

  const userName = userContext?.profile?.full_name || userContext?.email?.split("@")[0] || "Usuário";
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const serverTimeError = Boolean(userContext?.serverTimeError);
  const licenseActive = isLicenseActive(
    userContext?.license ?? null,
    getServerNowDate(userContext?.serverNowOffsetMs),
  );

  const summary = snapshot?.summary ?? {
    incomeCents: 0,
    expenseCents: 0,
    savingsCents: 0,
    savingsRatePercent: 0,
  };
  const totalBalanceCents = snapshot?.totalBalanceCents ?? 0;
  const balanceBreakdown = snapshot?.balanceBreakdown ?? {
    generalBalanceCents: 0,
    liquidAccountsCents: 0,
    investmentAccountsCents: 0,
    unlinkedPaidNetCents: 0,
    hasBreakdownDifference: false,
  };
  const planningSummary = snapshot?.planningSummary ?? {
    expectedIncomeCents: 0,
    receivedIncomeCents: 0,
    expectedExpenseCents: 0,
    paidExpenseCents: 0,
    expectedNetCents: 0,
  };
  const upcomingPayments = snapshot?.upcomingPayments ?? [];
  const upcomingTotalCents = upcomingPayments.reduce((acc, p) => acc + p.amount_cents, 0);
  const primaryGoal = snapshot?.goals[0] ?? null;

  const navItems = [
    { label: "Visão geral", icon: LayoutDashboard, href: "#overview" },
    { label: "Evolução financeira", icon: BarChart3, href: "#evolution" },
    { label: "Pagamentos", icon: CalendarDays, href: "#payments" },
  ];

  return (
    <div className="app-shell" data-testid={ready ? "dashboard-ready" : "dashboard-loading"}>
      {menu && <button className="sidebar-overlay" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? "is-open" : ""}`}>
        <a className="brand" href="#overview" aria-label="Melhorano, início">
          <span className="brand-mark">
            <Leaf size={22} strokeWidth={2.2} />
          </span>
          melhorano<span className="brand-dot">.</span>
        </a>
        <div className="workspace-label">SEU ESPAÇO FINANCEIRO</div>
        <nav aria-label="Navegação principal">
          <Link to="/" className="nav-item active" onClick={() => setMenu(false)}>
            <LayoutDashboard size={19} />
            Visão geral
            <span className="active-dot" />
          </Link>
          <Link to="/evolucao" className="nav-item" onClick={() => setMenu(false)}>
            <BarChart3 size={19} />
            Evolução financeira
          </Link>
          <Link to="/contas" className="nav-item" onClick={() => setMenu(false)}>
            <Wallet size={19} />
            Contas e carteiras
          </Link>
          <Link to="/cartoes" className="nav-item" onClick={() => setMenu(false)}>
            <CreditCard size={19} />
            Cartões e parcelas
          </Link>
          {navItems.slice(2).map(({ label, icon: Icon, href }) => (
            <a key={label} href={href} className="nav-item" onClick={() => setMenu(false)}>
              <Icon size={19} />
              {label}
            </a>
          ))}
          <Link to="/configuracoes" className="nav-item" onClick={() => setMenu(false)}>
            <Settings size={19} /> Configurações
          </Link>
          <Link to="/metas" className="nav-item" onClick={() => setMenu(false)}>
            <Target size={19} /> Metas
          </Link>
          <Link to="/compromissos" className="nav-item" onClick={() => setMenu(false)}>
            <CalendarDays size={19} /> Planejamento
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="journey-card">
            <span className="journey-icon">
              <Sparkles size={20} />
            </span>
            <h3>{licenseActive ? "Licença ativa." : serverTimeError ? "Validando acesso..." : "Licença inativa."}</h3>
            <p>
              {licenseActive
                ? "Seu espaço financeiro está liberado para lançamentos."
                : serverTimeError
                  ? "Confirmando horário do servidor..."
                  : "Modo somente leitura. Ative sua licença anual para editar."}
            </p>
          </div>
          <button type="button" onClick={handleSignOut} className="help-link w-full text-left">
            <LogOut size={18} /> Sair da conta
          </button>
          <div className="profile">
            <span className="avatar">{initials}</span>
            <div>
              <strong>{userName}</strong>
              <small>{userContext?.workspace?.name ?? "Meu espaço pessoal"}</small>
            </div>
            <span className="profile-status" />
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-button icon-button" aria-label="Abrir navegação" onClick={() => setMenu(!menu)}>
              {menu ? <X size={21} /> : <Menu size={21} />}
            </button>
            <span className="breadcrumb">
              Meu espaço <ChevronRight size={13} /> <strong>Visão geral</strong>
            </span>
          </div>
          <div className="topbar-right">
            <span className="year-tag">
              <span /> {currentYear}
            </span>
            <span className="top-avatar">{initials}</span>
          </div>
        </header>

        <main id="overview">
          <section className="page-heading">
            <div>
              <div className="eyebrow">CLAREZA PARA SEGUIR EM FRENTE</div>
              <h1>
                Seu panorama financeiro<span>.</span>
              </h1>
              <p>Olá, {userName.split(" ")[0]}. Vamos cuidar do seu próximo passo?</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a]"
              >
                <Plus size={16} /> Novo lançamento
              </button>
              <div className="period-picker" aria-label="Período do painel">
                <button
                  aria-label="Mês anterior"
                  disabled={month === 0}
                  onClick={() => routeNavigate({ search: { month: month - 1, year: currentYear } })}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  <CalendarDays size={16} />
                  {monthName} {currentYear}
                </span>
                <button
                  aria-label="Próximo mês"
                  disabled={month === 11}
                  onClick={() => routeNavigate({ search: { month: month + 1, year: currentYear } })}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>

          {dataLoading ? (
            <div className="card p-8 text-center text-sm text-[#5f726a]">Carregando lançamentos do mês...</div>
          ) : (
            <>
              <div className="summary-grid">
                <section
                  className="balance-card"
                  aria-label="Saldo geral"
                  style={
                    totalBalanceCents < 0
                      ? { background: "linear-gradient(135deg, #7f1d1d 0%, #991b1b 100%)" }
                      : undefined
                  }
                >
                  <div className="balance-top">
                    <span>
                      <Wallet size={17} /> Saldo geral{" "}
                      <InfoTip
                        light
                        text="O saldo representa o dinheiro contabilizado nas suas contas e investimentos, considerando os lançamentos e movimentações registrados (não inclui limite de cartão)."
                      />
                    </span>
                    <button
                      className="balance-eye"
                      aria-label={visible ? "Ocultar valores" : "Mostrar valores"}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <Eye size={19} /> : <EyeOff size={19} />}
                    </button>
                  </div>
                  <div className="balance-value">
                    {display(totalBalanceCents)}
                    <span>BRL</span>
                  </div>
                  {balanceBreakdown.hasBreakdownDifference && (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-white/80">
                      <span>Em contas e carteiras: {display(balanceBreakdown.liquidAccountsCents)}</span>
                      {balanceBreakdown.unlinkedPaidNetCents !== 0 && (
                        <span>Sem conta vinculada: {display(balanceBreakdown.unlinkedPaidNetCents)}</span>
                      )}
                      {balanceBreakdown.investmentAccountsCents !== 0 && (
                        <span>Investimentos: {display(balanceBreakdown.investmentAccountsCents)}</span>
                      )}
                    </div>
                  )}
                  <div className="balance-bottom">
                    <span className="balance-trend">
                      {totalBalanceCents < 0 ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}{" "}
                      {totalBalanceCents < 0 ? "Saldo negativo" : `${summary.savingsRatePercent}%`}
                    </span>
                    <span>{totalBalanceCents < 0 ? "atenção às despesas" : "taxa de economia no mês"}</span>
                  </div>
                  <div className="balance-decoration" aria-hidden="true">
                    <Leaf />
                  </div>
                </section>

                <section className="metric-card">
                  <div className="metric-top">
                    <span className="metric-icon mint">
                      <ArrowDownLeft size={19} />
                    </span>
                    <span>Receitas do mês</span>
                    <ArrowUpRight className="metric-arrow" size={16} />
                  </div>
                  <strong>{display(summary.incomeCents)}</strong>
                  <div className="metric-foot">
                    <span>Entradas em {monthName}</span>
                  </div>
                </section>

                <section className="metric-card">
                  <div className="metric-top">
                    <span className="metric-icon peach">
                      <ArrowUpRight size={19} />
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Despesas do mês{" "}
                      <InfoTip
                        align="right"
                        text="Este indicador considera as despesas efetivamente pagas. Compras no cartão aparecem como despesas quando a fatura é paga."
                      />
                    </span>
                    <ArrowUpRight className="metric-arrow" size={16} />
                  </div>
                  <strong>{display(summary.expenseCents)}</strong>
                  <div className="metric-foot">
                    <span>Saídas em {monthName}</span>
                  </div>
                </section>

                <section className="metric-card savings">
                  <div className="metric-top">
                    <span className="metric-icon lilac">
                      <PiggyBank size={19} />
                    </span>
                    <span>Economia do mês</span>
                    {summary.savingsCents < 0 ? (
                      <ArrowDownRight className="metric-arrow text-red-600" size={16} />
                    ) : (
                      <ArrowUpRight className="metric-arrow" size={16} />
                    )}
                  </div>
                  <strong className={summary.savingsCents < 0 ? "text-red-600" : undefined}>
                    {display(summary.savingsCents)}
                  </strong>
                  <div className="metric-foot">
                    <span className={summary.savingsCents < 0 ? "font-semibold text-red-600" : "positive"}>
                      {summary.savingsRatePercent}% da receita
                    </span>
                  </div>
                  <div className="savings-track">
                    <span style={{ width: `${Math.min(100, Math.max(0, summary.savingsRatePercent))}%` }} />
                  </div>
                  <small>
                    {summary.savingsCents < 0
                      ? "Despesas acima das receitas neste mês."
                      : "Calculado com base nos lançamentos reais."}
                  </small>
                </section>
              </div>

              <section className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-[#143529]">Como seu dinheiro está?</h2>
                    <p className="text-xs text-[#5f726a]">
                      {monthName} de {currentYear}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      summary.savingsCents < 0
                        ? "bg-red-50 text-red-700"
                        : summary.savingsCents > 0
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-[#eef2f0] text-[#5f726a]"
                    }`}
                  >
                    {summary.savingsCents < 0
                      ? "Resultado negativo"
                      : summary.savingsCents > 0
                        ? "Resultado positivo"
                        : "Em equilíbrio"}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <span className="text-xs text-[#5f726a]">Entrou</span>
                    <strong className="mt-0.5 block text-lg font-bold text-emerald-700">
                      {display(summary.incomeCents)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[#5f726a]">Saiu</span>
                    <strong className="mt-0.5 block text-lg font-bold text-[#d96b43]">
                      {display(summary.expenseCents)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-xs text-[#5f726a]">Resultado do mês</span>
                    <strong
                      className={`mt-0.5 block text-xl font-extrabold ${
                        summary.savingsCents < 0
                          ? "text-red-600"
                          : summary.savingsCents > 0
                            ? "text-emerald-700"
                            : "text-[#5f726a]"
                      }`}
                    >
                      {display(summary.savingsCents)}
                    </strong>
                  </div>
                </div>
              </section>

              <section className="card p-5" aria-label="Planejamento do mês">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#143529]">Planejamento do mês</h2>
                    <p className="text-xs text-[#5f726a]">Previsões não alteram o saldo geral até serem confirmadas.</p>
                  </div>
                  <Link
                    to="/compromissos"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#143529] hover:underline"
                  >
                    Gerenciar planejamento <ArrowUpRight size={14} />
                  </Link>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3">
                    <span className="text-[11px] text-[#5f726a]">Previsto a receber</span>
                    <strong className="mt-0.5 block text-sm font-bold text-[#143529]">
                      {display(planningSummary.expectedIncomeCents)}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3">
                    <span className="text-[11px] text-[#5f726a]">Já recebido</span>
                    <strong className="mt-0.5 block text-sm font-bold text-emerald-700">
                      {display(planningSummary.receivedIncomeCents)}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3">
                    <span className="text-[11px] text-[#5f726a]">Previsto a pagar</span>
                    <strong className="mt-0.5 block text-sm font-bold text-[#143529]">
                      {display(planningSummary.expectedExpenseCents)}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3">
                    <span className="text-[11px] text-[#5f726a]">Já pago</span>
                    <strong className="mt-0.5 block text-sm font-bold text-[#d96b43]">
                      {display(planningSummary.paidExpenseCents)}
                    </strong>
                  </div>
                  <div className="col-span-2 rounded-xl border border-[#e3e9e6] bg-[#f8faf9] p-3 sm:col-span-1">
                    <span className="text-[11px] text-[#5f726a]">Saldo previsto do mês</span>
                    <strong
                      className={`mt-0.5 block text-sm font-bold ${
                        planningSummary.expectedNetCents < 0
                          ? "text-red-600"
                          : planningSummary.expectedNetCents > 0
                            ? "text-emerald-700"
                            : "text-[#5f726a]"
                      }`}
                    >
                      {display(planningSummary.expectedNetCents)}
                    </strong>
                  </div>
                </div>

                <p className="mt-3 text-xs text-[#5f726a]">
                  {summary.incomeCents === 0 && summary.expenseCents === 0
                    ? `Nenhum lançamento registrado em ${monthName}.`
                    : summary.savingsCents < 0
                      ? `Você gastou ${display(Math.abs(summary.savingsCents))} a mais do que recebeu.`
                      : summary.savingsCents > 0
                        ? `Você economizou ${display(summary.savingsCents)} neste mês.`
                        : "Suas receitas e despesas estão empatadas neste mês."}
                  {summary.incomeCents > 0 &&
                    ` (Gastou ${Math.round((summary.expenseCents / summary.incomeCents) * 100)}% do que recebeu.)`}
                </p>
              </section>

              <section id="evolution" className="card evolution-card">
                <div className="section-heading">
                  <div>
                    <h2>Últimos 7 dias</h2>
                    <p>Entradas e saídas recentes do mês.</p>
                  </div>
                  <Link
                    to="/evolucao"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#143529] hover:underline"
                  >
                    Ver evolução financeira <ArrowUpRight size={14} />
                  </Link>
                </div>
                <div className="chart-heading">
                  <div className="chart-legend">
                    <span>
                      <i className="legend-dot income" />
                      Receitas
                    </span>
                    <span>
                      <i className="legend-dot expense" />
                      Despesas
                    </span>
                  </div>
                  <div className="period-result">
                    <span>Resultado do período</span>
                    <strong
                      style={{
                        color:
                          last7Days.netCents < 0
                            ? "#dc2626"
                            : last7Days.netCents === 0
                              ? "#5f726a"
                              : undefined,
                      }}
                    >
                      {display(last7Days.netCents)}{" "}
                      {last7Days.netCents < 0 ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
                    </strong>
                  </div>
                </div>
                <div
                  className="financial-chart"
                  data-testid="financial-chart"
                  aria-label="Gráfico de receitas e despesas por dia"
                  style={chartData.length === 0 ? { height: "auto", minHeight: "120px", padding: "12px 0" } : undefined}
                >
                  {ready && chartData.length > 0 ? (
                    <div className="h-full w-full overflow-x-auto">
                      <div
                        className="h-full"
                        style={{
                          minWidth: chartData.length > 5 ? `${chartData.length * 64}px` : "100%",
                        }}
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={chartData}
                            barGap={6}
                            barCategoryGap="32%"
                            margin={{ top: 18, right: 12, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid stroke="var(--border)" strokeDasharray="4 5" vertical={false} />
                            <XAxis
                              dataKey="day"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#143529", fontSize: 12, fontWeight: 600 }}
                              tickMargin={10}
                              tickFormatter={(day: string) => `${day} ${monthName.slice(0, 3).toUpperCase()}`}
                            />
                            <YAxis
                              axisLine={false}
                              tickLine={false}
                              width={56}
                              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                              tickFormatter={(value: number) =>
                                !visible ? "•••" : value >= 1000 ? `R$ ${(value / 1000).toFixed(1)}k` : `R$ ${value}`
                              }
                            />
                        <Tooltip
                          cursor={{ fill: "rgba(20, 53, 41, 0.04)" }}
                          content={({ active, payload, label }) => {
                            if (!active || !payload?.length) return null;
                            const incomeVal = Number(payload.find((p) => p.dataKey === "income")?.value ?? 0);
                            const expenseVal = Number(payload.find((p) => p.dataKey === "expense")?.value ?? 0);
                            const incomeCents = Math.round(incomeVal * 100);
                            const expenseCents = Math.round(expenseVal * 100);
                            const dayNet = incomeCents - expenseCents;
                            return (
                              <div className="rounded-xl border border-[#d6e0dc] bg-white px-3.5 py-2.5 text-xs shadow-md">
                                <p className="font-bold text-[#143529]">
                                  {label} de {monthName.toLowerCase()} de {currentYear}
                                </p>
                                <div className="mt-1.5 space-y-1">
                                  <p className="text-emerald-700">
                                    Entradas: <strong>{visible ? formatBRL(incomeCents) : "•••••"}</strong>
                                  </p>
                                  <p className="text-[#d96b43]">
                                    Saídas: <strong>{visible ? formatBRL(expenseCents) : "•••••"}</strong>
                                  </p>
                                  <p
                                    className={`border-t border-[#eef2f0] pt-1 font-semibold ${
                                      dayNet < 0 ? "text-red-600" : dayNet > 0 ? "text-emerald-700" : "text-[#5f726a]"
                                    }`}
                                  >
                                    Resultado do dia: {visible ? formatBRL(dayNet) : "•••••"}
                                  </p>
                                </div>
                              </div>
                            );
                          }}
                        />
                        <Bar isAnimationActive={false} dataKey="income" name="Receitas" fill="var(--chart-income)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                        <Bar isAnimationActive={false} dataKey="expense" name="Despesas" fill="var(--chart-expense)" radius={[6, 6, 0, 0]} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center rounded-xl border border-dashed border-[#d6e0dc] bg-[#f9fbfa] px-6 py-6 text-center text-sm text-[#5f726a]">
                      Nenhum lançamento registrado em {monthName} {currentYear}. Clique em &ldquo;Novo lançamento&rdquo; para começar.
                    </div>
                  )}
                </div>
                <div className="chart-insight">
                  <span>
                    <Sparkles size={16} />
                    {!last7Days.hasActivity ? (
                      <>
                        <strong>Nenhuma movimentação nos últimos 7 dias.</strong>{" "}
                        Quando houver entradas ou saídas nesse intervalo, o resumo aparecerá aqui.
                      </>
                    ) : (
                      <>
                        <strong>{last7Days.netCents >= 0 ? "Balanço positivo nos últimos 7 dias." : "Atenção aos últimos 7 dias."}</strong>{" "}
                        {last7Days.netCents >= 0
                          ? "Suas entradas superam ou igualam as saídas nesse intervalo."
                          : "Suas saídas superam as entradas nesse intervalo."}
                      </>
                    )}
                  </span>
                  <span className="insight-pill">
                    Dados reais <Check size={12} />
                  </span>
                </div>
              </section>

              <div className="details-grid">
                <section id="payments" className="card payments-card">
                  <div className="section-heading">
                    <div>
                      <h2>
                        Próximos pagamentos <span className="count-badge">{upcomingPayments.length}</span>
                      </h2>
                      <p>Organize hoje. Fique tranquilo amanhã.</p>
                    </div>
                    <CalendarDays size={19} className="muted-icon" />
                  </div>
                  <div className="payment-list">
                    {upcomingPayments.length === 0 ? (
                      <p className="py-4 text-sm text-[#5f726a]">Nenhum pagamento pendente.</p>
                    ) : (
                      upcomingPayments.map((item) => (
                        <div className="payment-row" key={item.id}>
                          <span className="payment-icon blue">
                            <Wallet size={19} />
                          </span>
                          <div className="payment-name">
                            <strong>{item.description}</strong>
                            <small>{item.due_date ?? item.competence_date}</small>
                          </div>
                          <div className="payment-amount">
                            <strong>{display(item.amount_cents)}</strong>
                            <span>Pendente</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="payment-total">
                    <span>
                      Total previsto <CircleHelp size={13} />
                    </span>
                    <strong>{display(upcomingTotalCents)}</strong>
                  </div>
                </section>
              </div>

              <section className="card p-6">
                <div className="section-heading">
                  <div>
                    <h2>Lançamentos de {monthName}</h2>
                    <p>Edite, filtre ou exclua suas movimentações do mês.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5f726a]" />
                      <input
                        type="text"
                        value={txSearch}
                        onChange={(e) => setTxSearch(e.target.value)}
                        placeholder="Buscar..."
                        className="rounded-xl border border-[#d6e0dc] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#143529]"
                      />
                    </div>
                    <select
                      value={txKindFilter}
                      onChange={(e) => setTxKindFilter(e.target.value as "all" | "income" | "expense")}
                      className="rounded-xl border border-[#d6e0dc] px-3 py-1.5 text-xs outline-none focus:border-[#143529]"
                    >
                      <option value="all">Todos</option>
                      <option value="income">Receitas</option>
                      <option value="expense">Despesas</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4 divide-y divide-[#eef2f0]">
                  {(snapshot?.transactions ?? [])
                    .filter((t) => txKindFilter === "all" || t.kind === txKindFilter)
                    .filter((t) => t.description.toLowerCase().includes(txSearch.toLowerCase()))
                    .map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <div className="min-w-0 flex-1">
                          <strong className="block truncate text-[#143529]">{tx.description}</strong>
                          <small className="text-xs text-[#5f726a]">
                            {tx.competence_date} · {tx.status === "paid" ? "Pago" : "Pendente"}
                          </small>
                        </div>
                        <strong className={tx.kind === "income" ? "text-emerald-700" : "text-red-600"}>
                          {tx.kind === "income" ? "+" : "-"} {display(tx.amount_cents)}
                        </strong>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tx)}
                            aria-label={`Editar ${tx.description}`}
                            className="rounded-lg p-1.5 text-[#5f726a] hover:bg-[#f2f5f3] hover:text-[#143529]"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTransaction(tx)}
                            aria-label={`Excluir ${tx.description}`}
                            className="rounded-lg p-1.5 text-[#5f726a] hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  {(snapshot?.transactions ?? []).length === 0 && (
                    <p className="py-4 text-center text-sm text-[#5f726a]">Nenhum lançamento neste mês.</p>
                  )}
                </div>
              </section>

              <section className="achievement">
                <span className="achievement-icon">
                  <Trophy size={22} />
                </span>
                <div>
                  <strong>Melhorano {currentYear}</strong>
                  <p>Painel conectado ao Supabase com isolamento por usuário e cálculos em centavos.</p>
                </div>
                <span className="achievement-tag">
                  {licenseActive ? "Licença ativa" : serverTimeError ? "Validando" : "Modo leitura"}
                </span>
              </section>
            </>
          )}

          <footer id="demo-note">
            <span className="footer-brand">
              <Leaf size={14} /> melhorano
            </span>
            <p>Dados reais protegidos por RLS · valores em centavos.</p>
            <span>Mais clareza. Mais possibilidades.</span>
          </footer>
        </main>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">
                {editingTx ? "Editar lançamento" : "Novo lançamento"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar modal">
                <X size={20} />
              </button>
            </div>
            {txError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {txError}
              </div>
            )}
            <form onSubmit={handleSaveTransaction} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTxKind("expense")}
                  className={`rounded-xl border py-2 text-sm font-medium ${
                    txKind === "expense" ? "border-[#143529] bg-[#143529] text-white" : "border-[#d6e0dc] text-[#143529]"
                  }`}
                >
                  Despesa
                </button>
                <button
                  type="button"
                  onClick={() => setTxKind("income")}
                  className={`rounded-xl border py-2 text-sm font-medium ${
                    txKind === "income" ? "border-[#143529] bg-[#143529] text-white" : "border-[#d6e0dc] text-[#143529]"
                  }`}
                >
                  Receita
                </button>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Descrição</label>
                <input
                  type="text"
                  required
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  placeholder="Ex: Supermercado ou Salário"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Valor (R$)</label>
                  <input
                    type="text"
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Data</label>
                  <input
                    type="date"
                    required
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Situação</label>
                <select
                  value={txStatus}
                  onChange={(e) => setTxStatus(e.target.value as "paid" | "pending")}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                >
                  <option value="paid">Pago / Recebido</option>
                  <option value="pending">Pendente</option>
                </select>
              </div>
              {(snapshot?.accounts.length ?? 0) > 0 ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Conta / Carteira (opcional)</label>
                  <select
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="">Não vincular a uma conta</option>
                    {snapshot?.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <p className="text-xs text-[#5f726a]">
                  Nenhuma conta cadastrada — o lançamento será registrado sem conta vinculada.
                </p>
              )}
              <button
                type="submit"
                disabled={txSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {txSaving ? "Salvando..." : "Salvar lançamento"}
              </button>
            </form>
          </div>
        </div>
      )}
      {deletingTx && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 py-6 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tx-title"
          onClick={() => {
            if (!deleteSaving) {
              setDeletingTx(null);
      toast.success("Lançamento excluído com sucesso.");
              setDeleteError(null);
            }
          }}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-tx-title" className="text-lg font-bold tracking-tight text-[#143529]">
              Excluir lançamento?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#5f726a]">
              O lançamento <strong className="font-semibold text-[#143529]">"{deletingTx.description}"</strong> será
              excluído permanentemente e os saldos serão recalculados.
            </p>

            {deleteError && (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleteSaving}
                onClick={() => {
                  setDeletingTx(null);
      toast.success("Lançamento excluído com sucesso.");
                  setDeleteError(null);
                }}
                className="w-full rounded-xl border border-[#d6e0dc] px-4 py-2.5 text-sm font-medium text-[#5f726a] transition hover:bg-[#f6f8f7] hover:text-[#143529] disabled:opacity-60 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteSaving}
                onClick={() => void confirmDeleteTransaction()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60 sm:w-auto"
              >
                {deleteSaving && <Loader2 size={15} className="animate-spin" />}
                {deleteSaving ? "Excluindo..." : "Excluir lançamento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
