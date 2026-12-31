import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  Building2,
  CalendarClock,
  CreditCard,
  Landmark,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Settings,
  Target,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import {
  createAccount,
  createTransfer,
  deleteTransfer,
  type TransferRecord,
  fetchAccountsWithBalances,
  updateAccount,
  type AccountType,
} from "@/services/accounts.service";
import { formatBRL, parseBRLToCents } from "@/domain/finance";

export const Route = createFileRoute("/contas")({
  head: () => ({
    meta: [{ title: "Contas e Carteiras — Melhorano" }],
  }),
  component: ContasPage,
});

const accountTypeLabel: Record<AccountType, string> = {
  checking: "Conta corrente",
  savings: "Poupança",
  wallet: "Dinheiro / Carteira",
  investment: "Investimento",
  other: "Outros",
};

function AccountIcon({ type }: { type: AccountType }) {
  if (type === "savings") return <PiggyBank size={18} />;
  if (type === "investment") return <TrendingUp size={18} />;
  if (type === "wallet") return <Wallet size={18} />;
  if (type === "checking") return <Landmark size={18} />;
  return <Building2 size={18} />;
}

function ContasPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);

  const [accountModal, setAccountModal] = useState(false);
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accName, setAccName] = useState("");
  const [accType, setAccType] = useState<AccountType>("checking");
  const [accInstitution, setAccInstitution] = useState("");
  const [accInitial, setAccInitial] = useState("0,00");
  const [accError, setAccError] = useState<string | null>(null);
  const [accSaving, setAccSaving] = useState(false);

  const [transferModal, setTransferModal] = useState(false);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [trAmount, setTrAmount] = useState("");
  const [trDate, setTrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [trDesc, setTrDesc] = useState("");
  const [trKey, setTrKey] = useState("");
  const [trError, setTrError] = useState<string | null>(null);
  const [trSaving, setTrSaving] = useState(false);
  const [deleteTransferTarget, setDeleteTransferTarget] = useState<TransferRecord | null>(null);
  const [deletingTransfer, setDeletingTransfer] = useState(false);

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
    queryKey: ["accounts-with-balances", workspaceId],
    queryFn: () => fetchAccountsWithBalances(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const accounts = data?.accounts ?? [];
  const transfers = data?.transfers ?? [];
  const activeAccounts = accounts.filter((a) => a.is_active);
  const availableLiquidCents = activeAccounts
    .filter((a) => a.type !== "investment")
    .reduce((acc, a) => acc + a.current_balance_cents, 0);
  const investedCents = activeAccounts
    .filter((a) => a.type === "investment")
    .reduce((acc, a) => acc + a.current_balance_cents, 0);

  function openNewAccountModal() {
    setEditingAccountId(null);
    setAccName("");
    setAccType("checking");
    setAccInstitution("");
    setAccInitial("0,00");
    setAccError(null);
    setAccountModal(true);
  }

  function openEditAccountModal(acc: (typeof accounts)[number]) {
    setEditingAccountId(acc.id);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccInstitution(acc.institution ?? "");
    setAccInitial((acc.initial_balance_cents / 100).toFixed(2).replace(".", ","));
    setAccError(null);
    setAccountModal(true);
  }

  async function handleSaveAccount(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !userContext?.userId) return;
    setAccError(null);
    setAccSaving(true);
    try {
      if (editingAccountId) {
        await updateAccount(editingAccountId, {
          name: accName.trim(),
          type: accType,
          institution: accInstitution.trim() || null,
          initial_balance_cents: parseBRLToCents(accInitial),
        });
      } else {
        await createAccount({
          workspace_id: workspaceId,
          owner_user_id: userContext.userId,
          name: accName.trim(),
          type: accType,
          institution: accInstitution.trim() || null,
          initial_balance_cents: parseBRLToCents(accInitial),
        });
      }
      setEditingAccountId(null);
      setAccName("");
      setAccInstitution("");
      setAccInitial("0,00");
      setAccountModal(false);
      await queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] });
      toast.success(editingAccountId ? "Conta atualizada com sucesso." : "Conta criada com sucesso.");
    } catch (err) {
      setAccError(err instanceof Error ? err.message : "Erro ao salvar conta. Verifique sua licença.");
    } finally {
      setAccSaving(false);
    }
  }

  function openTransferModal() {
    setFromId(activeAccounts[0]?.id ?? "");
    setToId(activeAccounts[1]?.id ?? "");
    setTrAmount("");
    setTrDesc("");
    setTrError(null);
    setTrKey(`tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setTransferModal(true);
  }

  const fromAccount = activeAccounts.find((a) => a.id === fromId);
  const trAmountCents = parseBRLToCents(trAmount);
  const willGoNegative = Boolean(fromAccount && trAmountCents > fromAccount.current_balance_cents);

  async function handleCreateTransfer(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !userContext?.userId) return;
    setTrError(null);
    setTrSaving(true);
    try {
      await createTransfer({
        workspace_id: workspaceId,
        created_by: userContext.userId,
        from_account_id: fromId,
        to_account_id: toId,
        amount_cents: trAmountCents,
        transfer_date: trDate,
        description: trDesc.trim() || null,
        idempotency_key: trKey,
      });
      setTransferModal(false);
      await queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] });
      toast.success("Transferência realizada com sucesso.");
    } catch (err) {
      setTrError(err instanceof Error ? err.message : "Erro ao transferir. Verifique sua licença.");
    } finally {
      setTrSaving(false);
    }
  }

  if (authLoading || !userContext) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] text-sm text-[#5f726a]">
        Carregando contas e carteiras...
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
          <Link to="/contas" className="nav-item active" onClick={() => setMenu(false)}>
            <Wallet size={19} /> Contas e carteiras
            <span className="active-dot" />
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
        </header>

        <main className="space-y-6">
          <section className="page-heading">
            <div>
              <div className="eyebrow">ONDE ESTÁ SEU DINHEIRO</div>
              <h1>
                Contas e carteiras<span>.</span>
              </h1>
              <p>
                Organize onde seu dinheiro está guardado (cadastro manual e opcional, sem conexão automática com bancos).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeAccounts.length >= 2 && (
                <button
                  type="button"
                  onClick={openTransferModal}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#d6e0dc] bg-white px-4 py-2.5 text-sm font-semibold text-[#143529] hover:bg-[#f6f8f7]"
                >
                  <ArrowLeftRight size={16} /> Transferir
                </button>
              )}
              <button
                type="button"
                onClick={openNewAccountModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a]"
              >
                <Plus size={16} /> Nova conta
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Saldo em contas e carteiras</span>
              <strong className={`mt-1 block text-xl font-bold ${availableLiquidCents < 0 ? "text-red-600" : "text-[#143529]"}`}>
                {formatBRL(availableLiquidCents)}
              </strong>
            </div>
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Total investido</span>
              <strong className="mt-1 block text-xl font-bold text-emerald-700">{formatBRL(investedCents)}</strong>
            </div>
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Contas ativas</span>
              <strong className="mt-1 block text-xl font-bold text-[#143529]">{activeAccounts.length}</strong>
            </div>
          </div>

          {dataLoading ? (
            <div className="card p-8 text-center text-sm text-[#5f726a]">Carregando contas...</div>
          ) : accounts.length === 0 ? (
            <div className="card p-6 text-center text-sm text-[#5f726a]">
              <strong className="block text-[#143529]">Nenhuma conta cadastrada ainda.</strong>
              <p className="mt-1 text-xs">
                Este módulo é opcional e manual (sem conexão automática com bancos). Você pode usar o Melhorano normalmente sem contas ou clicar em &ldquo;Nova conta&rdquo; para acompanhar cada saldo.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {accounts.map((acc) => (
                <div key={acc.id} className={`card p-5 ${!acc.is_active ? "opacity-60" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef2f0] text-[#143529]">
                        <AccountIcon type={acc.type} />
                      </span>
                      <div>
                        <strong className="block text-sm font-bold text-[#143529]">{acc.name}</strong>
                        <small className="text-xs text-[#5f726a]">
                          {accountTypeLabel[acc.type]}
                          {acc.institution ? ` · ${acc.institution}` : ""}
                        </small>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditAccountModal(acc)}
                        className="rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-xs font-medium text-[#143529] hover:bg-[#f6f8f7]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateAccount(acc.id, { is_active: !acc.is_active });
                          await Promise.all([
                            queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] }),
                            queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
                          ]);
                        }}
                        className="rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-xs font-medium text-[#5f726a] hover:text-[#143529]"
                      >
                        {acc.is_active ? "Ativa" : "Inativa"}
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <span className="text-xs text-[#5f726a]">Saldo atual</span>
                    <strong className={`text-lg font-bold ${acc.current_balance_cents < 0 ? "text-red-600" : "text-[#143529]"}`}>
                      {formatBRL(acc.current_balance_cents)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          {transfers.length > 0 && (
            <section className="card p-6">
              <h2 className="text-base font-bold text-[#143529]">Últimas transferências</h2>
              <div className="mt-4 divide-y divide-[#eef2f0]">
                {transfers.map((tr) => {
                  const from = accounts.find((a) => a.id === tr.from_account_id)?.name ?? "Conta";
                  const to = accounts.find((a) => a.id === tr.to_account_id)?.name ?? "Conta";
                  return (
                    <div key={tr.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <strong className="text-[#143529]">
                          {from} → {to}
                        </strong>
                        <small className="block text-xs text-[#5f726a]">
                          {tr.transfer_date}
                          {tr.description ? ` · ${tr.description}` : ""}
                        </small>
                      </div>
                      <div className="flex items-center gap-3">
                        <strong className="text-[#143529]">{formatBRL(tr.amount_cents)}</strong>
                        <button
                          type="button"
                          onClick={() => setDeleteTransferTarget(tr)}
                          className="rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-xs text-[#5f726a] hover:border-red-200 hover:text-red-600"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>
      </div>

      {accountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">{editingAccountId ? "Editar conta" : "Nova conta"}</h2>
              <button type="button" onClick={() => setAccountModal(false)}>
                <X size={20} />
              </button>
            </div>
            {accError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{accError}</div>}
            <form onSubmit={handleSaveAccount} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Nome da conta</label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ex: Nubank, Carteira, Poupança"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Tipo</label>
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as AccountType)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  >
                    <option value="checking">Conta corrente</option>
                    <option value="savings">Poupança</option>
                    <option value="wallet">Dinheiro / Carteira</option>
                    <option value="investment">Investimento</option>
                    <option value="other">Outros</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Saldo inicial (R$)</label>
                  <input
                    type="text"
                    required
                    value={accInitial}
                    onChange={(e) => setAccInitial(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                  <p className="mt-1 text-[11px] text-[#5f726a]">
                    Ponto de partida da conta; alterá-lo não duplica nem apaga lançamentos.
                  </p>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Instituição (opcional)</label>
                <input
                  type="text"
                  value={accInstitution}
                  onChange={(e) => setAccInstitution(e.target.value)}
                  placeholder="Ex: Banco do Brasil, Itaú"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <button
                type="submit"
                disabled={accSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {accSaving ? "Salvando..." : "Salvar conta"}
              </button>
            </form>
          </div>
        </div>
      )}

      {transferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">Transferir entre contas</h2>
              <button type="button" onClick={() => setTransferModal(false)}>
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#5f726a]">
              Transfira dinheiro entre suas próprias contas sem registrar uma nova receita ou despesa.
            </p>
            {trError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{trError}</div>}
            <form onSubmit={handleCreateTransfer} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Conta de origem</label>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatBRL(a.current_balance_cents)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Conta de destino</label>
                <select
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatBRL(a.current_balance_cents)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Valor (R$)</label>
                  <input
                    type="text"
                    required
                    value={trAmount}
                    onChange={(e) => setTrAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Data</label>
                  <input
                    type="date"
                    required
                    value={trDate}
                    onChange={(e) => setTrDate(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
              </div>
              {willGoNegative && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Atenção: o saldo da conta de origem ficará negativo após esta transferência.
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Descrição (opcional)</label>
                <input
                  type="text"
                  value={trDesc}
                  onChange={(e) => setTrDesc(e.target.value)}
                  placeholder="Ex: Reserva mensal"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <button
                type="submit"
                disabled={trSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {trSaving ? "Transferindo..." : "Confirmar transferência"}
              </button>
            </form>
          </div>
        </div>
      )}
      {deleteTransferTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-transfer-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!deletingTransfer) setDeleteTransferTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 id="delete-transfer-title" className="text-lg font-bold text-[#143529]">
              Excluir transferência?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5f726a]">
              A transferência de <strong className="text-[#143529]">{formatBRL(deleteTransferTarget.amount_cents)}</strong> será removida e os saldos das duas contas serão recalculados automaticamente.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingTransfer}
                onClick={() => setDeleteTransferTarget(null)}
                className="rounded-xl border border-[#d6e0dc] px-4 py-2 text-xs font-semibold text-[#5f726a] hover:bg-[#f6f8f7]"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={deletingTransfer}
                onClick={async () => {
                  if (!workspaceId) return;
                  setDeletingTransfer(true);
                  try {
                    await deleteTransfer(deleteTransferTarget.id, workspaceId);
                    setDeleteTransferTarget(null);
                    await Promise.all([
                      queryClient.invalidateQueries({ queryKey: ["accounts-with-balances", workspaceId] }),
                      queryClient.invalidateQueries({ queryKey: ["dashboard-snapshot", workspaceId] }),
                    ]);
                    toast.success("Transferência excluída.");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Erro ao excluir transferência.");
                  } finally {
                    setDeletingTransfer(false);
                  }
                }}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingTransfer ? "Excluindo..." : "Confirmar exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
