import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { trackMetaInitiateCheckout } from "@/lib/meta-pixel";

export const Route = createFileRoute("/pixel-debug")({
  component: PixelDebugPage,
});

interface ResourceSnapshot {
  name: string;
  durationMs: number;
  responseStatus?: number | undefined;
}

function PixelDebugPage() {
  const isDev = import.meta.env.DEV;

  const [fbqType, setFbqType] = useState<string>("não verificado");
  const [hasCallMethod, setHasCallMethod] = useState<boolean>(false);
  const [scriptFoundInDom, setScriptFoundInDom] = useState<boolean>(false);
  const [scriptLoadEvent, setScriptLoadEvent] = useState<string>(
    "Não capturado após montagem (o script pode ter carregado antes da montagem desta página)",
  );
  const [scriptErrorEvent, setScriptErrorEvent] = useState<string>("Nenhum erro capturado");
  const [resources, setResources] = useState<ResourceSnapshot[]>([]);
  const [manualTestSent, setManualTestSent] = useState<number>(0);

  const refreshState = () => {
    if (typeof window === "undefined") return;

    const fbq = (window as unknown as { fbq?: { callMethod?: unknown } }).fbq;
    setFbqType(typeof fbq);
    setHasCallMethod(Boolean(fbq && typeof fbq.callMethod === "function"));

    const scripts = Array.from(
      document.querySelectorAll<HTMLScriptElement>('script[src*="connect.facebook.net"]'),
    );
    setScriptFoundInDom(scripts.length > 0);

    const perfEntries = performance
      .getEntriesByType("resource")
      .filter((entry) => entry.name.includes("facebook"))
      .map((entry) => {
        const res = entry as PerformanceResourceTiming & { responseStatus?: number };
        return {
          name: res.name,
          durationMs: Math.round(res.duration),
          responseStatus: typeof res.responseStatus === "number" ? res.responseStatus : undefined,
        };
      });
    setResources(perfEntries);
  };

  useEffect(() => {
    if (!isDev || typeof window === "undefined") return;

    refreshState();

    const scripts = Array.from(
      document.querySelectorAll<HTMLScriptElement>('script[src*="connect.facebook.net"]'),
    );
    const onLoad = () => {
      setScriptLoadEvent("Evento load disparado");
      refreshState();
    };
    const onError = () => {
      setScriptErrorEvent("Evento error disparado ao carregar fbevents.js");
      refreshState();
    };

    scripts.forEach((s) => {
      s.addEventListener("load", onLoad);
      s.addEventListener("error", onError);
    });

    return () => {
      scripts.forEach((s) => {
        s.removeEventListener("load", onLoad);
        s.removeEventListener("error", onError);
      });
    };
  }, [isDev]);

  if (!isDev) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8faf9] px-4 text-center text-[#143529]">
        <p className="text-sm font-medium">Página disponível apenas em ambiente de desenvolvimento.</p>
      </div>
    );
  }

  const handleManualInitiateCheckout = () => {
    trackMetaInitiateCheckout();
    setManualTestSent((c) => c + 1);
    setTimeout(refreshState, 250);
  };

  return (
    <div className="min-h-screen bg-[#f8faf9] px-4 py-10 text-[#143529]">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-xs">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
            Diagnóstico local (somente desenvolvimento)
          </p>
          <h1 className="mt-1 text-2xl font-bold">Meta Pixel — Estado Técnico</h1>
          <p className="mt-2 text-sm text-[#5f726a]">
            A existência de <code>window.fbq</code> ou do script no DOM não comprova entrega efetiva
            para a Meta. A confirmação de envio depende da aba Network ou do Gerenciador de Eventos.
          </p>
        </div>

        <div className="rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Leitura atual do navegador</h2>
            <button
              type="button"
              onClick={refreshState}
              className="rounded-lg border border-[#e3e9e6] px-3 py-1.5 text-xs font-semibold hover:bg-[#f6f8f7]"
            >
              Atualizar leitura
            </button>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex justify-between border-b border-[#e3e9e6] pb-2">
              <dt className="text-[#5f726a]">typeof window.fbq</dt>
              <dd className="font-mono font-semibold">{fbqType}</dd>
            </div>
            <div className="flex justify-between border-b border-[#e3e9e6] pb-2">
              <dt className="text-[#5f726a]">window.fbq.callMethod existe</dt>
              <dd className="font-mono font-semibold">{hasCallMethod ? "sim" : "não"}</dd>
            </div>
            <div className="flex justify-between border-b border-[#e3e9e6] pb-2">
              <dt className="text-[#5f726a]">Script fbevents.js encontrado no DOM</dt>
              <dd className="font-mono font-semibold">{scriptFoundInDom ? "sim" : "não"}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#e3e9e6] pb-2">
              <dt className="text-[#5f726a]">Evento load do script</dt>
              <dd className="text-right font-medium">{scriptLoadEvent}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#e3e9e6] pb-2">
              <dt className="text-[#5f726a]">Evento error do script</dt>
              <dd className="text-right font-medium">{scriptErrorEvent}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-2xl border border-[#e3e9e6] bg-white p-6 shadow-xs">
          <h2 className="text-lg font-semibold">
            Requisições na Performance API ({resources.length})
          </h2>
          {resources.length === 0 ? (
            <p className="mt-2 text-sm text-[#5f726a]">
              Nenhuma entrada contendo &quot;facebook&quot; encontrada em{" "}
              <code>performance.getEntriesByType(&apos;resource&apos;)</code>.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {resources.map((r, i) => (
                <li key={i} className="rounded-lg bg-[#f8faf9] p-3 font-mono">
                  <div className="break-all font-semibold">{r.name}</div>
                  <div className="mt-1 text-[#5f726a]">
                    duração: {r.durationMs}ms | status HTTP:{" "}
                    {r.responseStatus !== undefined
                      ? r.responseStatus
                      : "não informado pela Performance API"}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6">
          <h2 className="text-base font-bold text-[#143529]">
            Teste manual de diagnóstico (InitiateCheckout)
          </h2>
          <p className="mt-1.5 text-sm text-[#3b5248]">
            Este botão dispara um evento <strong>real de diagnóstico</strong> (
            <code>InitiateCheckout</code>, BRL 49.9) para a Meta sem abrir o checkout da Cakto.
          </p>
          <div className="mt-4 flex items-center gap-4">
            <button
              type="button"
              onClick={handleManualInitiateCheckout}
              className="rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4a3a]"
            >
              Disparar InitiateCheckout (diagnóstico)
            </button>
            {manualTestSent > 0 && (
              <span className="text-xs font-medium text-[#143529]">
                Disparado manualmente {manualTestSent}x nesta sessão.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
