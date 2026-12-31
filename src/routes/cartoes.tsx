import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShoppingBag,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import { fetchAccountsWithBalances } from "@/services/accounts.service";
import {
  createCard,
  updateCard,
  createInstallmentPurchase,
  fetchCardsWithSummary,
  payCardStatement,
  type CardStatementSummary,
  type CardWithSummary,
} from "@/services/cards.service";
import { InfoTip } from "@/components/InfoTip";
import { formatBRL, parseBRLToCents } from "@/domain/finance";

export const Route = createFileRoute("/cartoes")({
  head: () => ({
    meta: [{ title: "Cartões e Parcelamentos — Melhorano" }],
  }),
  component: CartoesPage,
});

function CartoesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);

  const [cardModal, setCardModal] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [cardName, setCardName] = useState("");
  const [cardLimit, setCardLimit] = useState("2000,00");
  const [closingDay, setClosingDay] = useState("10");
  const [dueDay, setDueDay] = useState("17");
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardSaving, setCardSaving] = useState(false);

  const [purchaseModal, setPurchaseModal] = useState(false);
  const [pCardId, setPCardId] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pAmount, setPAmount] = useState("");
  const [pInstallments, setPInstallments] = useState("1");
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pKey, setPKey] = useState("");
  const [pError, setPError] = useState<string | null>(null);
  const [pSaving, setPSaving] = useState(false);

  const [payModal, setPayModal] = useState<{ card: CardWithSummary; statement: CardStatementSummary } | null>(null);
  const [payAccountId, setPayAccountId] = useState("");
  const [payError, setPayError] = useState<string | null>(null);
  const [paySaving, setPaySaving] = useState(false);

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

  const { data: cardsData, isLoading: dataLoading } = useQuery({
    queryKey: ["cards-summary", workspaceId],
    queryFn: () => fetchCardsWithSummary(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const { data: accountsData } = useQuery({
    queryKey: ["accounts-with-balances", workspaceId],
    queryFn: () => fetchAccountsWithBalances(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const cards = cardsData?.cards ?? [];
  const activeAccounts = (accountsData?.accounts ?? []).filter((a) => a.is_active);
  const totalLimitCents = cards.filter((c) => c.is_active).reduce((acc, c) => acc + c.credit_limit_cents, 0);
  const totalUsedCents = cards.filter((c) => c.is_active).reduce((acc, c) => acc + c.used_limit_cents, 0);

  function openNewCardModal() {
    setEditingCardId(null);
    setCardName("");
    setCardLimit("2000,00");
    setClosingDay("10");
    setDueDay("17");
    setCardError(null);
    setCardModal(true);
  }

  function openEditCardModal(card: CardWithSummary) {
    setEditingCardId(card.id);
    setCardName(card.name);
    setCardLimit((card.credit_limit_cents / 100).toFixed(2).replace(".", ","));
    setClosingDay(String(card.closing_day));
    setDueDay(String(card.due_day));
    setCardError(null);
    setCardModal(true);
  }

  async function handleSaveCard(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    setCardError(null);
    setCardSaving(true);
    try {
      if (editingCardId) {
        await updateCard(editingCardId, {
          name: cardName.trim(),
          credit_limit_cents: parseBRLToCents(cardLimit),
          closing_day: Number(closingDay),
          due_day: Number(dueDay),
        });
      } else {
        await createCard({
          workspace_id: workspaceId,
          name: cardName.trim(),
          credit_limit_cents: parseBRLToCents(cardLimit),
          closing_day: Number(closingDay),
          due_day: Number(dueDay),
        });
      }
      setEditingCardId(null);
      setCardName("");
      setCardModal(false);
      await queryClient.invalidateQueries({ queryKey: ["cards-summary", workspaceId] });
      toast.success(editingCardId ? "Cartão atualizado com sucesso." : "Cartão cadastrado com sucesso.");
    } catch (err) {
      setCardError(err instanceof Error ? err.message : "Erro ao salvar cartão. Verifique sua licença.");
    } finally {
      setCardSaving(false);
    }
  }

  async function handleCreatePurchase(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !userContext?.userId) return;
    const card = cards.find((c) => c.id === pCardId);
    if (!card) return;
    setPError(null);
    setPSaving(true);
    try {
      await createInstallmentPurchase({
        workspace_id: workspaceId,
        credit_card_id: card.id,
        created_by: userContext.userId,
        description: pDesc.trim(),
        total_amount_cents: parseBRLToCents(pAmount),
        total_installments: Math.max(1, Number(pInstallments)),
        purchase_date: pDate,
        closing_day: card.closing_day,
        due_day: card.due_day,
        idempotency_key: pKey,
      });
      setPDesc("");
      setPAmount("");
      setPInstallments("1");
      setPurchaseModal(false);
      await queryClient.invalidateQueries({ queryKey: ["cards-summary", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] });
      toast.success("Compra registrada com sucesso.");
    } catch (err) {
      setPError(err instanceof Error ? err.message : "Erro ao registrar compra. Verifique sua licença.");
    } finally {
      setPSaving(false);
    }
  }

  async function handlePayStatement(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !userContext?.userId || !payModal) return;
    setPayError(null);
    setPaySaving(true);
    try {
      await payCardStatement({
        workspace_id: workspaceId,
        created_by: userContext.userId,
        credit_card_id: payModal.card.id,
        card_name: payModal.card.name,
        account_id: payAccountId,
        year_month: payModal.statement.yearMonth,
        amount_cents: payModal.statement.pendingCents,
        installment_ids: payModal.statement.installmentIds,
        payment_date: new Date().toISOString().slice(0, 10),
      });
      setPayModal(null);
      await queryClient.invalidateQueries({ queryKey: ["cards-summary", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["evolucao-transactions", workspaceId] });
      toast.success("Fatura paga com sucesso.");
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Erro ao pagar fatura.");
    } finally {
      setPaySaving(false);
    }
  }

  if (authLoading || !userContext) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] text-sm text-[#5f726a]">
        Carregando cartões...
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
          <Link to="/evolucao" className="nav-item" onClick={() => setMenu(false)}>
            <BarChart3 size={19} /> Evolução financeira
          </Link>
          <Link to="/contas" className="nav-item" onClick={() => setMenu(false)}>
            <Wallet size={19} /> Contas e carteiras
          </Link>
          <Link to="/cartoes" className="nav-item active" onClick={() => setMenu(false)}>
            <CreditCard size={19} /> Cartões e parcelas
            <span className="active-dot" />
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
        </header>

        <main className="space-y-6">
          <section className="page-heading">
            <div>
              <div className="eyebrow">CRÉDITO SEM SURPRESAS</div>
              <h1>
                Cartões e parcelamentos<span>.</span>
              </h1>
              <p>
                Acompanhe compras, parcelas futuras e faturas (cadastro manual e opcional). O pagamento da fatura não duplica despesas.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {cards.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPCardId(cards[0]!.id);
                    setPKey(`inst-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
                    setPError(null);
                    setPurchaseModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#d6e0dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#143529] hover:bg-[#f6f8f7]"
                >
                  <ShoppingBag size={16} /> Nova compra
                </button>
              )}
              <button
                type="button"
                onClick={openNewCardModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a]"
              >
                <Plus size={16} /> Novo cartão
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Limite total</span>
              <strong className="mt-1 block text-xl font-bold text-[#143529]">{formatBRL(totalLimitCents)}</strong>
            </div>
            <div className="card p-5">
              <span className="inline-flex items-center gap-1 text-xs text-[#5f726a]">
                Faturas a pagar (comprometido){" "}
                <InfoTip text="Quando você faz uma compra no cartão, ela entra no controle do cartão e compromete seu limite. O saldo da sua conta só é atualizado quando você paga a fatura. Enquanto a fatura não for paga, as compras e parcelas ficam acompanhadas como valores pendentes." />
              </span>
              <strong className="mt-1 block text-xl font-bold text-[#d96b43]">{formatBRL(totalUsedCents)}</strong>
            </div>
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Limite disponível</span>
              <strong className="mt-1 block text-xl font-bold text-emerald-700">
                {formatBRL(totalLimitCents - totalUsedCents)}
              </strong>
            </div>
          </div>

          {dataLoading ? (
            <div className="card p-8 text-center text-sm text-[#5f726a]">Carregando cartões...</div>
          ) : cards.length === 0 ? (
            <div className="card p-6 text-center text-sm text-[#5f726a]">
              <strong className="block text-[#143529]">Nenhum cartão cadastrado ainda.</strong>
              <p className="mt-1 text-xs">
                Este módulo é opcional e manual (sem integração automática com bancos). Você pode usar o Melhorano normalmente sem cartão ou clicar em &ldquo;Novo cartão&rdquo; para acompanhar parcelas e faturas.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {cards.map((card) => (
                <section key={card.id} className="card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef2f0] text-[#143529]">
                        <CreditCard size={19} />
                      </span>
                      <div>
                        <strong className="block text-base font-bold text-[#143529]">{card.name}</strong>
                        <small className="text-xs text-[#5f726a]">
                          Fecha dia {card.closing_day} · Vence dia {card.due_day}
                        </small>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="block text-xs text-[#5f726a]">Disponível</span>
                        <strong className="text-base font-bold text-emerald-700">{formatBRL(card.available_limit_cents)}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditCardModal(card)}
                        className="rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-xs font-medium text-[#143529] hover:bg-[#f6f8f7]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateCard(card.id, { is_active: !card.is_active });
                          await queryClient.invalidateQueries({ queryKey: ["cards-summary", workspaceId] });
                        }}
                        className="rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-xs font-medium text-[#5f726a] hover:text-[#143529]"
                      >
                        {card.is_active ? "Ativo" : "Inativo"}
                      </button>
                    </div>
                  </div>

                  {card.statements.length > 0 && (
                    <div className="mt-4 divide-y divide-[#eef2f0] border-t border-[#eef2f0] pt-3">
                      {card.statements.map((st) => (
                        <div key={st.yearMonth} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                          <div>
                            <strong className="text-[#143529]">Fatura {st.yearMonth}</strong>
                            <small className="ml-2 text-xs text-[#5f726a]">
                              {st.status === "paid" ? "Paga" : st.status === "overdue" ? "Vencida" : "Em aberto"}
                            </small>
                          </div>
                          <div className="flex items-center gap-3">
                            <strong className="text-[#143529]">{formatBRL(st.totalCents)}</strong>
                            {st.pendingCents > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayAccountId(activeAccounts[0]?.id ?? "");
                                  setPayError(null);
                                  setPayModal({ card, statement: st });
                                }}
                                className="rounded-lg bg-[#143529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4a3a]"
                              >
                                Pagar fatura
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                <CheckCircle2 size={14} /> Quitada
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </main>
      </div>

      {cardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">{editingCardId ? "Editar cartão" : "Novo cartão"}</h2>
              <button type="button" onClick={() => setCardModal(false)}>
                <X size={20} />
              </button>
            </div>
            {cardError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{cardError}</div>}
            <form onSubmit={handleSaveCard} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Nome do cartão</label>
                <input
                  type="text"
                  required
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Ex: Nubank, Itaú Click"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Limite (R$)</label>
                <input
                  type="text"
                  required
                  value={cardLimit}
                  onChange={(e) => setCardLimit(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
                <p className="mt-1 text-[11px] text-[#5f726a]">Valor máximo de crédito liberado pelo banco.</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Dia de fechamento</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={closingDay}
                    onChange={(e) => setClosingDay(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                  <p className="mt-1 text-[11px] text-[#5f726a]">Dia em que a fatura fecha.</p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Dia de vencimento</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                  <p className="mt-1 text-[11px] text-[#5f726a]">Data limite para pagar.</p>
                </div>
              </div>
              <button
                type="submit"
                disabled={cardSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {cardSaving ? "Salvando..." : "Salvar cartão"}
              </button>
            </form>
          </div>
        </div>
      )}

      {purchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">Nova compra no cartão</h2>
              <button type="button" onClick={() => setPurchaseModal(false)}>
                <X size={20} />
              </button>
            </div>
            {pError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{pError}</div>}
            <form onSubmit={handleCreatePurchase} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Cartão</label>
                <select
                  value={pCardId}
                  onChange={(e) => setPCardId(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Descrição</label>
                <input
                  type="text"
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="Ex: Notebook, Supermercado"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Total (R$)</label>
                  <input
                    type="text"
                    required
                    value={pAmount}
                    onChange={(e) => setPAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Parcelas</label>
                  <input
                    type="number"
                    min={1}
                    max={48}
                    required
                    value={pInstallments}
                    onChange={(e) => setPInstallments(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Data</label>
                  <input
                    type="date"
                    required
                    value={pDate}
                    onChange={(e) => setPDate(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={pSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {pSaving ? "Salvando..." : "Registrar compra"}
              </button>
            </form>
          </div>
        </div>
      )}

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">Pagar fatura {payModal.statement.yearMonth}</h2>
              <button type="button" onClick={() => setPayModal(null)}>
                <X size={20} />
              </button>
            </div>
            {payError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{payError}</div>}
            <form onSubmit={handlePayStatement} className="mt-4 space-y-3">
              <p className="text-sm text-[#5f726a]">
                Valor da fatura: <strong className="text-[#143529]">{formatBRL(payModal.statement.pendingCents)}</strong>
              </p>
              <p className="text-xs text-[#5f726a]">
                O valor sairá da conta escolhida para quitar as parcelas desta fatura, sem duplicar despesas no seu resultado.
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Conta de pagamento</label>
                <select
                  required
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                >
                  {activeAccounts.length === 0 && <option value="">Cadastre uma conta em Contas e Carteiras</option>}
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatBRL(a.current_balance_cents)})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={paySaving || !payAccountId}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {paySaving ? "Processando..." : "Confirmar pagamento"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
