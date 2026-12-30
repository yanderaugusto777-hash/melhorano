import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  PauseCircle,
  Plus,
  Settings,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import {
  createGoal,
  fetchGoalsWithContributions,
  recordGoalMovement,
  updateGoal,
  type GoalStatus,
  type GoalWithContributions,
} from "@/services/goals.service";
import {
  calculateMonthlyGoalEstimate,
  calculateProgressPercent,
  formatBRL,
  parseBRLToCents,
} from "@/domain/finance";

export const Route = createFileRoute("/metas")({
  head: () => ({
    meta: [{ title: "Metas Financeiras — Melhorano" }],
  }),
  component: MetasPage,
});

const GOAL_TYPE_SUGGESTIONS = [
  "Reserva de emergência",
  "Juntar dinheiro",
  "Viagem",
  "Comprar um carro",
  "Comprar uma casa",
  "Quitar uma dívida",
  "Aumentar patrimônio",
];

const statusLabel: Record<GoalStatus, string> = {
  active: "Ativa",
  paused: "Pausada",
  completed: "Concluída",
  canceled: "Cancelada",
};

function MetasPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);

  const [goalModal, setGoalModal] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [gName, setGName] = useState("");
  const [gType, setGType] = useState("Reserva de emergência");
  const [gTarget, setGTarget] = useState("");
  const [gInitial, setGInitial] = useState("0,00");
  const [gDeadline, setGDeadline] = useState("");
  const [gError, setGError] = useState<string | null>(null);
  const [gSaving, setGSaving] = useState(false);

  const [moveModal, setMoveModal] = useState<{ goal: GoalWithContributions; kind: "deposit" | "withdraw" } | null>(null);
  const [mAmount, setMAmount] = useState("");
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mNotes, setMNotes] = useState("");
  const [mError, setMError] = useState<string | null>(null);
  const [mSaving, setMSaving] = useState(false);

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

  const { data: goals = [], isLoading: dataLoading } = useQuery({
    queryKey: ["goals-with-contributions", workspaceId],
    queryFn: () => fetchGoalsWithContributions(workspaceId!),
    enabled: Boolean(workspaceId),
  });

  const activeGoals = goals.filter((g) => g.status === "active");
  const totalSavedCents = goals.filter((g) => g.status !== "canceled").reduce((acc, g) => acc + g.current_cents, 0);
  const totalRemainingCents = activeGoals.reduce(
    (acc, g) => acc + Math.max(0, g.target_cents - g.current_cents),
    0
  );

  useEffect(() => {
    if ((!goalModal && !moveModal) || gSaving || mSaving) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setGoalModal(false);
        setMoveModal(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goalModal, moveModal, gSaving, mSaving]);

  function openNewGoalModal() {
    setEditingGoalId(null);
    setGName("");
    setGType("Reserva de emergência");
    setGTarget("");
    setGInitial("0,00");
    setGDeadline("");
    setGError(null);
    setGoalModal(true);
  }

  function openEditGoalModal(goal: GoalWithContributions) {
    setEditingGoalId(goal.id);
    setGName(goal.name);
    setGType(goal.goal_type || "Personalizada");
    setGTarget((goal.target_cents / 100).toFixed(2).replace(".", ","));
    setGDeadline(goal.deadline ?? "");
    setGError(null);
    setGoalModal(true);
  }

  async function handleSaveGoal(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId) return;
    setGError(null);
    const targetCents = parseBRLToCents(gTarget);
    if (targetCents <= 0) {
      setGError("Informe um valor desejado maior que zero.");
      return;
    }

    setGSaving(true);
    try {
      if (editingGoalId) {
        await updateGoal(editingGoalId, {
          name: gName.trim(),
          goal_type: gType.trim() || "Personalizada",
          target_cents: targetCents,
          deadline: gDeadline || null,
        });
      } else {
        await createGoal({
          workspace_id: workspaceId,
          name: gName.trim(),
          goal_type: gType.trim() || "Personalizada",
          target_cents: targetCents,
          current_cents: Math.max(0, parseBRLToCents(gInitial)),
          deadline: gDeadline || null,
        });
      }
      setGoalModal(false);
      await queryClient.invalidateQueries({ queryKey: ["goals-with-contributions", workspaceId] });
      toast.success(editingGoalId ? "Meta atualizada com sucesso." : "Meta criada com sucesso.");
    } catch (err) {
      setGError(err instanceof Error ? err.message : "Erro ao salvar meta. Verifique sua licença.");
    } finally {
      setGSaving(false);
    }
  }

  async function handleMoveSubmit(e: FormEvent) {
    e.preventDefault();
    if (!workspaceId || !moveModal) return;
    setMError(null);
    const amountCents = parseBRLToCents(mAmount);
    if (amountCents <= 0) {
      setMError("Informe um valor maior que zero.");
      return;
    }
    if (moveModal.kind === "withdraw" && amountCents > moveModal.goal.current_cents) {
      setMError("Não é possível retirar um valor maior que o acumulado na meta.");
      return;
    }

    setMSaving(true);
    try {
      await recordGoalMovement({
        goal_id: moveModal.goal.id,
        kind: moveModal.kind,
        amount_cents: amountCents,
        movement_date: mDate,
        notes: mNotes,
      });
      setMoveModal(null);
      setMAmount("");
      setMNotes("");
      await queryClient.invalidateQueries({ queryKey: ["goals-with-contributions", workspaceId] });
      toast.success(moveModal.kind === "deposit" ? "Depósito registrado na meta." : "Retirada registrada na meta.");
    } catch (err) {
      setMError(err instanceof Error ? err.message : "Erro ao registrar movimentação.");
    } finally {
      setMSaving(false);
    }
  }

  async function handleChangeStatus(goal: GoalWithContributions, status: GoalStatus) {
    if (!workspaceId) return;
    try {
      await updateGoal(goal.id, { status });
      await queryClient.invalidateQueries({ queryKey: ["goals-with-contributions", workspaceId] });
      toast.success(`Meta marcada como ${statusLabel[status].toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar status da meta.");
    }
  }

  return (
    <div className="app-shell">
      {menu && <button className="sidebar-overlay" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
      <aside className={`sidebar ${menu ? "is-open" : ""}`}>
        <div className="mobile-drawer-head md:hidden">
          <span className="eyebrow">Navegação</span>
          <button type="button" className="menu-close" aria-label="Fechar navegação" onClick={() => setMenu(false)}>
            <X size={20} />
          </button>
        </div>
        <Link className="brand" to="/" onClick={() => setMenu(false)}>
          <span className="brand-mark">
            <Leaf size={21} strokeWidth={2.2} />
          </span>
          melhorano<span>.</span>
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
          <Link to="/compromissos" className="nav-item" onClick={() => setMenu(false)}>
            <ArrowUpRight size={19} /> Compromissos
          </Link>
          <Link to="/metas" className="nav-item active" onClick={() => setMenu(false)}>
            <Target size={19} /> Metas
            <span className="active-dot" />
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
            <div className="breadcrumb">Meu espaço &rsaquo; <strong>Metas</strong></div>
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
              <div className="eyebrow">SEUS OBJETIVOS</div>
              <h1>
                Metas financeiras<span>.</span>
              </h1>
              <p>
                Acompanhe quanto já guardou e quanto falta. Depósitos em metas não criam despesas nem alteram o saldo das suas contas.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewGoalModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a]"
            >
              <Plus size={16} /> Nova meta
            </button>
          </section>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Total guardado em metas</span>
              <strong className="mt-1 block text-xl font-bold text-[#143529]">{formatBRL(totalSavedCents)}</strong>
            </div>
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Falta para metas ativas</span>
              <strong className="mt-1 block text-xl font-bold text-[#143529]">{formatBRL(totalRemainingCents)}</strong>
            </div>
            <div className="card p-5">
              <span className="text-xs text-[#5f726a]">Metas ativas</span>
              <strong className="mt-1 block text-xl font-bold text-[#143529]">{activeGoals.length}</strong>
            </div>
          </div>

          {dataLoading ? (
            <div className="card mt-6 p-8 text-center text-sm text-[#5f726a]">Carregando metas...</div>
          ) : goals.length === 0 ? (
            <div className="card mt-6 p-6 text-center text-sm text-[#5f726a]">
              <strong className="block text-[#143529]">Nenhuma meta cadastrada ainda.</strong>
              <p className="mt-1 text-xs">
                Crie objetivos como reserva de emergência, viagem ou quitação de dívidas. O progresso é controlado separadamente, sem gerar despesas automáticas.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {goals.map((goal) => {
                const percent = calculateProgressPercent(goal.current_cents, goal.target_cents);
                const remaining = Math.max(0, goal.target_cents - goal.current_cents);
                const estimate =
                  goal.status === "active"
                    ? calculateMonthlyGoalEstimate(goal.target_cents, goal.current_cents, goal.deadline)
                    : null;

                return (
                  <section key={goal.id} className={`card p-5 ${goal.status === "canceled" ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-medium text-[#5f726a]">{goal.goal_type}</span>
                        <h2 className="text-base font-bold text-[#143529]">{goal.name}</h2>
                      </div>
                      <span className="rounded-lg bg-[#eef2f0] px-2.5 py-1 text-xs font-medium text-[#143529]">
                        {statusLabel[goal.status]}
                      </span>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-semibold text-[#143529]">{formatBRL(goal.current_cents)}</span>
                        <span className="text-[#5f726a]">de {formatBRL(goal.target_cents)} ({percent}%)</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#eef2f0]">
                        <div className="h-full rounded-full bg-[#143529]" style={{ width: `${percent}%` }} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f726a]">
                        <span>Falta: <strong className="text-[#143529]">{formatBRL(remaining)}</strong></span>
                        {estimate && (
                          <span>
                            Sugestão: <strong className="text-[#143529]">{formatBRL(estimate.monthlyCents)}/mês</strong> ({estimate.monthsRemaining}m)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[#eef2f0] pt-3">
                      {goal.status === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setMError(null);
                              setMAmount("");
                              setMNotes("");
                              setMoveModal({ goal, kind: "deposit" });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#143529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1d4a3a]"
                          >
                            <ArrowUpRight size={14} /> Guardar
                          </button>
                          <button
                            type="button"
                            disabled={goal.current_cents <= 0}
                            onClick={() => {
                              setMError(null);
                              setMAmount("");
                              setMNotes("");
                              setMoveModal({ goal, kind: "withdraw" });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0dc] px-3 py-1.5 text-xs font-medium text-[#143529] hover:bg-[#f6f8f7] disabled:opacity-50"
                          >
                            <ArrowDownLeft size={14} /> Retirar
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditGoalModal(goal)}
                        className="rounded-lg border border-[#d6e0dc] px-2.5 py-1.5 text-xs font-medium text-[#5f726a] hover:text-[#143529]"
                      >
                        Editar
                      </button>
                      {goal.status === "active" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleChangeStatus(goal, "paused")}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0dc] px-2.5 py-1.5 text-xs font-medium text-[#5f726a] hover:text-[#143529]"
                          >
                            <PauseCircle size={13} /> Pausar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleChangeStatus(goal, "completed")}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0dc] px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 size={13} /> Concluir
                          </button>
                        </>
                      )}
                      {(goal.status === "paused" || goal.status === "canceled") && (
                        <button
                          type="button"
                          onClick={() => void handleChangeStatus(goal, "active")}
                          className="rounded-lg border border-[#d6e0dc] px-2.5 py-1.5 text-xs font-medium text-[#143529] hover:bg-[#f6f8f7]"
                        >
                          Reativar
                        </button>
                      )}
                      {goal.status !== "canceled" && (
                        <button
                          type="button"
                          onClick={() => void handleChangeStatus(goal, "canceled")}
                          className="rounded-lg border border-[#d6e0dc] px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>

                    {goal.contributions.length > 0 && (
                      <div className="mt-3 border-t border-[#eef2f0] pt-2.5">
                        <span className="text-[11px] font-medium text-[#5f726a]">Últimas movimentações</span>
                        <div className="mt-1.5 space-y-1">
                          {goal.contributions.slice(0, 3).map((c) => (
                            <div key={c.id} className="flex items-center justify-between text-xs">
                              <span className="text-[#5f726a]">
                                {c.contribution_date} {c.notes ? `· ${c.notes}` : ""}
                              </span>
                              <strong className={c.kind === "withdraw" ? "text-red-600" : "text-emerald-700"}>
                                {c.kind === "withdraw" ? "-" : "+"} {formatBRL(c.amount_cents)}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {goalModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!gSaving) setGoalModal(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">{editingGoalId ? "Editar meta" : "Nova meta"}</h2>
              <button type="button" onClick={() => setGoalModal(false)}>
                <X size={20} />
              </button>
            </div>
            {gError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{gError}</div>}
            <form onSubmit={handleSaveGoal} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Nome da meta</label>
                <input
                  type="text"
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Ex: Reserva de emergência, Viagem"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Finalidade (livre)</label>
                <input
                  type="text"
                  list="goal-type-suggestions"
                  value={gType}
                  onChange={(e) => setGType(e.target.value)}
                  placeholder="Escolha ou digite a finalidade"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
                <datalist id="goal-type-suggestions">
                  {GOAL_TYPE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Valor desejado (R$)</label>
                  <input
                    type="text"
                    required
                    value={gTarget}
                    onChange={(e) => setGTarget(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                {!editingGoalId && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#143529]">Já guardado (R$)</label>
                    <input
                      type="text"
                      value={gInitial}
                      onChange={(e) => setGInitial(e.target.value)}
                      className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Data desejada (opcional)</label>
                <input
                  type="date"
                  value={gDeadline}
                  onChange={(e) => setGDeadline(e.target.value)}
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <button
                type="submit"
                disabled={gSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {gSaving ? "Salvando..." : "Salvar meta"}
              </button>
            </form>
          </div>
        </div>
      )}

      {moveModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={() => {
            if (!mSaving) setMoveModal(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#143529]">
                {moveModal.kind === "deposit" ? "Guardar na meta" : "Retirar da meta"}
              </h2>
              <button type="button" onClick={() => setMoveModal(null)}>
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#5f726a]">
              Meta: <strong className="text-[#143529]">{moveModal.goal.name}</strong> · Acumulado:{" "}
              <strong className="text-[#143529]">{formatBRL(moveModal.goal.current_cents)}</strong>
            </p>
            {mError && <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{mError}</div>}
            <form onSubmit={handleMoveSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Valor (R$)</label>
                  <input
                    type="text"
                    required
                    value={mAmount}
                    onChange={(e) => setMAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#143529]">Data</label>
                  <input
                    type="date"
                    required
                    value={mDate}
                    onChange={(e) => setMDate(e.target.value)}
                    className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#143529]">Observação (opcional)</label>
                <input
                  type="text"
                  value={mNotes}
                  onChange={(e) => setMNotes(e.target.value)}
                  placeholder="Ex: Aporte do mês"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3 py-2 text-sm outline-none focus:border-[#143529]"
                />
              </div>
              <button
                type="submit"
                disabled={mSaving}
                className="w-full rounded-xl bg-[#143529] py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {mSaving ? "Registrando..." : moveModal.kind === "deposit" ? "Confirmar depósito" : "Confirmar retirada"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
