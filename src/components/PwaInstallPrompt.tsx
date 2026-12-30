import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Download, Share, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  initPwaListeners,
  isIosSafari,
  isStandaloneMode,
  PWA_DISMISS_STORAGE_KEY,
  subscribePwaState,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa";
import { fetchUserContext } from "@/services/auth.service";
import { getServerNowDate, isLicenseActive } from "@/types/database";

export function PwaInstallPrompt() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const [installing, setInstalling] = useState(false);

  const { data: userContext } = useQuery({
    queryKey: ["user-context"],
    queryFn: fetchUserContext,
    retry: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    initPwaListeners();

    if (isStandaloneMode()) {
      setDismissed(true);
      return;
    }

    if (window.localStorage.getItem(PWA_DISMISS_STORAGE_KEY) === "1") {
      setDismissed(true);
      return;
    }

    setDismissed(false);
    setDeferredPrompt(getDeferredInstallPrompt());

    if (isIosSafari()) {
      setShowIosGuide(true);
    }

    return subscribePwaState(() => {
      setDeferredPrompt(getDeferredInstallPrompt());
      if (isStandaloneMode() || window.localStorage.getItem(PWA_DISMISS_STORAGE_KEY) === "1") {
        setDismissed(true);
      }
    });
  }, []);

  if (pathname === "/login" || pathname === "/configuracoes" || dismissed || !userContext) {
    return null;
  }

  const licenseActive = isLicenseActive(
    userContext.license,
    getServerNowDate(userContext.serverNowOffsetMs)
  );
  if (!licenseActive) {
    return null;
  }

  if (!deferredPrompt && !showIosGuide) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PWA_DISMISS_STORAGE_KEY, "1");
    }
  }

  async function handleInstall() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        handleDismiss();
      }
      clearDeferredInstallPrompt();
    } finally {
      setInstalling(false);
    }
  }

  return (
    <aside
      aria-label="Instalar aplicativo Melhorano"
      className="fixed right-4 bottom-4 left-4 z-40 mx-auto max-w-md rounded-2xl border border-[#d6e0dc] bg-white p-4 shadow-xl sm:left-auto"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#143529] text-[#d4edbc]">
          <Smartphone size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#143529]">Tenha o Melhorano sempre à mão.</h3>
            <button
              type="button"
              aria-label="Dispensar convite de instalação"
              onClick={handleDismiss}
              className="rounded-lg p-1 text-[#5f726a] transition hover:bg-[#f6f8f7] hover:text-[#143529]"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#5f726a]">
            Instale o Melhorano na tela inicial do seu celular e acesse seu espaço financeiro com mais praticidade.
          </p>

          {deferredPrompt ? (
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstall()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#143529] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
              >
                <Download size={14} />
                {installing ? "Instalando..." : "Instalar aplicativo"}
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="rounded-xl px-3 py-2 text-xs font-medium text-[#5f726a] transition hover:bg-[#f6f8f7]"
              >
                Agora não
              </button>
            </div>
          ) : (
            <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-[#f6f8f7] px-3 py-2 text-xs text-[#143529]">
              <Share size={14} className="shrink-0" />
              <span>
                No Safari, toque em <strong>Compartilhar</strong> e depois em{" "}
                <strong>Adicionar à Tela de Início</strong>.
              </span>
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
