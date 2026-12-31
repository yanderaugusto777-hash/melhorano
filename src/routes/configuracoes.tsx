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
  Download,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Settings,
  Share,
  Smartphone,
  Target,
  User,
  Wallet,
  X,
} from "lucide-react";
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  initPwaListeners,
  isIosSafari,
  isStandaloneMode,
  subscribePwaState,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa";
import { fetchUserContext, signOut, updateProfileName } from "@/services/auth.service";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [{ title: "Configurações — Melhorano" }],
  }),
  component: ConfiguracoesPage,
});

function ConfiguracoesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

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

  const [fullName, setFullName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (userContext?.profile?.full_name) {
      setFullName(userContext.profile.full_name);
    }
  }, [userContext?.profile?.full_name]);

  const [standalone, setStandalone] = useState(false);
  const [iosSafari, setIosSafari] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    initPwaListeners();
    setStandalone(isStandaloneMode());
    setIosSafari(isIosSafari());
    setDeferredPrompt(getDeferredInstallPrompt());

    return subscribePwaState(() => {
      setStandalone(isStandaloneMode());
      setDeferredPrompt(getDeferredInstallPrompt());
    });
  }, []);

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    setNameError(null);
    const trimmed = fullName.trim();
    if (!trimmed) {
      setNameError("Informe como você gostaria de ser chamado.");
      return;
    }
    if (trimmed.length > 80) {
      setNameError("O nome deve ter no máximo 80 caracteres.");
      return;
    }

    setSavingName(true);
    try {
      await updateProfileName(trimmed);
      await queryClient.invalidateQueries({ queryKey: ["user-context"] });
      toast.success("Nome atualizado com sucesso.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível salvar seu nome.";
      setNameError(msg);
      toast.error(msg);
    } finally {
      setSavingName(false);
    }
  }

  async function handleInstallApp() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        toast.success("Aplicativo instalado com sucesso.");
      }
      clearDeferredInstallPrompt();
    } finally {
      setInstalling(false);
    }
  }

  return (
    <div className="app-shell">
      {menuOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Fechar navegação"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className={`sidebar ${menuOpen ? "is-open" : ""}`}>
        <div className="mobile-drawer-head">
          <span className="eyebrow">Navegação</span>
          <button
            type="button"
            className="menu-btn"
            aria-label="Fechar menu"
            onClick={() => setMenuOpen(false)}
          >
            <X size={20} />
          </button>
        </div>
        <Link to="/" className="brand">
          <span className="brand-badge">
            <Leaf size={22} strokeWidth={2.2} />
          </span>
          melhorano<span className="brand-dot">.</span>
        </Link>
        <div className="workspace-label">SEU ESPAÇO FINANCEIRO</div>
        <nav aria-label="Navegação principal">
          <Link to="/" className="nav-item" onClick={() => setMenuOpen(false)}>
            <LayoutDashboard size={19} /> Visão geral
          </Link>
          <Link to="/evolucao" className="nav-item" onClick={() => setMenuOpen(false)}>
            <BarChart3 size={19} /> Evolução financeira
          </Link>
          <Link to="/contas" className="nav-item" onClick={() => setMenuOpen(false)}>
            <Wallet size={19} /> Contas e carteiras
          </Link>
          <Link to="/cartoes" className="nav-item" onClick={() => setMenuOpen(false)}>
            <CreditCard size={19} /> Cartões e parcelas
          </Link>
          <Link to="/compromissos" className="nav-item" onClick={() => setMenuOpen(false)}>
            <CalendarClock size={19} /> Planejamento
          </Link>
          <Link to="/metas" className="nav-item" onClick={() => setMenuOpen(false)}>
            <Target size={19} /> Metas
          </Link>
          <Link to="/configuracoes" className="nav-item active" onClick={() => setMenuOpen(false)}>
            <Settings size={19} /> Configurações
            <span className="active-dot" />
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <button
            type="button"
            onClick={async () => {
              await signOut();
              await navigate({ to: "/login" });
            }}
            className="nav-item w-full text-left text-red-700 hover:bg-red-50"
          >
            <LogOut size={18} /> Sair da conta
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <main className="main">
        <div className="topbar">
          <button
            type="button"
            className="menu-btn"
            aria-label="Abrir navegação"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={22} />
          </button>
          <Link to="/" className="inline-flex items-center gap-2 text-sm text-[#5f726a] hover:text-[#143529]">
            <ArrowLeft size={16} /> Voltar para Visão geral
          </Link>
        </div>

        <section className="hero">
          <div>
            <div className="eyebrow">PREFERÊNCIAS DA CONTA</div>
            <h1 className="page-title">Configurações.</h1>
            <p className="page-subtitle">Personalize seu nome de exibição e gerencie a instalação do aplicativo.</p>
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="card">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#143529]">
                <User size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#143529]">Meu perfil</h2>
                <p className="text-xs text-[#5f726a]">
                  Esse nome será utilizado nas saudações e na identificação do seu perfil no Melhorano.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSaveName(e)} className="space-y-4">
              <div>
                <label htmlFor="profile-full-name" className="mb-1.5 block text-sm font-medium text-[#143529]">
                  Como você gostaria de ser chamado?
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  maxLength={80}
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ex: Yan"
                  className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
                />
              </div>

              {nameError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700">
                  {nameError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingName}
                className="rounded-xl bg-[#143529] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                {savingName ? "Salvando..." : "Salvar alterações"}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#143529]">
                <Smartphone size={18} />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#143529]">Instalar aplicativo</h2>
                <p className="text-xs text-[#5f726a]">
                  Adicione o Melhorano à tela inicial do seu celular para acessar seu espaço financeiro com mais praticidade.
                </p>
              </div>
            </div>

            {standalone ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <CheckCircle2 size={18} className="shrink-0 text-emerald-700" />
                <span>Você já está utilizando o Melhorano como aplicativo instalado.</span>
              </div>
            ) : deferredPrompt ? (
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallApp()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#143529] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                <Download size={16} />
                {installing ? "Instalando..." : "Instalar aplicativo"}
              </button>
            ) : iosSafari ? (
              <div className="flex items-start gap-2.5 rounded-xl bg-[#f6f8f7] px-4 py-3 text-xs leading-relaxed text-[#143529]">
                <Share size={16} className="mt-0.5 shrink-0" />
                <span>
                  No Safari do iPhone ou iPad, toque em <strong>Compartilhar</strong> e selecione{" "}
                  <strong>Adicionar à Tela de Início</strong>.
                </span>
              </div>
            ) : (
              <p className="rounded-xl bg-[#f6f8f7] px-4 py-3 text-xs leading-relaxed text-[#5f726a]">
                Para instalar manualmente, abra o menu do seu navegador (⋮) e toque em{" "}
                <strong className="text-[#143529]">Instalar aplicativo</strong> ou{" "}
                <strong className="text-[#143529]">Adicionar à tela inicial</strong>.
              </p>
            )}
          </div>
        </section>
        </main>
      </div>
    </div>
  );
}
