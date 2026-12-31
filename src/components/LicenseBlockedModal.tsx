import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle, ExternalLink, Loader2, Lock, LogOut, RefreshCw } from "lucide-react";
import { trackMetaInitiateCheckout } from "@/lib/meta-pixel";
import { fetchUserContext, signOut } from "@/services/auth.service";
import { getServerNowDate, isLicenseActive } from "@/types/database";

const CHECKOUT_URL = "https://pay.cakto.com.br/3f7qjvq_1582794?sck=pagina-de-vendas";

export function LicenseBlockedModal() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const { data: userContext, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["user-context"],
    queryFn: fetchUserContext,
    staleTime: 0,
    retry: false,
    refetchIntervalInBackground: true,
    refetchInterval: (query) => {
      const ctx = query.state.data;
      if (!ctx || isLicenseActive(ctx.license, getServerNowDate(ctx.serverNowOffsetMs))) return false;
      return 4000;
    },
  });

  if (pathname === "/login" || pathname === "/lp" || isLoading || !userContext) {
    return null;
  }

  const license = userContext.license;
  const serverNow = getServerNowDate(userContext.serverNowOffsetMs);
  if (isLicenseActive(license, serverNow)) {
    return null;
  }

  const isCanceled = license?.status === "canceled";
  const isExpired =
    license?.status === "expired" ||
    Boolean(license?.status === "active" && license.valid_until && serverNow && new Date(license.valid_until) <= serverNow);
  const isServerTimeError = Boolean(userContext.serverTimeError && !isCanceled && !isExpired);

  const title = isCanceled
    ? "Seu acesso ao Melhorano foi encerrado."
    : isExpired
      ? "Sua licença anual expirou."
      : isServerTimeError
        ? "Instabilidade temporária ao validar seu acesso"
        : "Ativando seu acesso...";

  const description = isCanceled
    ? "O acesso ao seu espaço financeiro está temporariamente bloqueado porque sua licença foi cancelada ou reembolsada. Seus dados permanecem preservados conforme a política de retenção do Melhorano."
    : isExpired
      ? "O período de 12 meses da sua licença anual terminou. Seus dados históricos continuam preservados com segurança."
      : isServerTimeError
        ? "Não foi possível confirmar o horário do servidor no momento. Estamos tentando novamente automaticamente — seu acesso será liberado assim que a conexão estabilizar."
        : "Se você acabou de concluir sua compra, aguarde alguns instantes enquanto confirmamos seu pagamento. É necessário entrar com o mesmo e-mail utilizado na compra na Cakto — se entrou com outro e-mail, saia abaixo e acesse com o e-mail correto.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="license-blocked-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#e3e9e6] bg-white p-7 shadow-2xl">
        <div
          className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${
            isCanceled || isExpired ? "bg-red-50 text-red-600" : "bg-emerald-50 text-[#143529]"
          }`}
        >
          {isCanceled ? (
            <Lock size={22} />
          ) : isExpired ? (
            <AlertTriangle size={22} />
          ) : (
            <Loader2 size={22} className="animate-spin" />
          )}
        </div>

        <h2 id="license-blocked-title" className="text-xl font-bold tracking-tight text-[#143529]">
          {title}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5f726a]">{description}</p>
        <p className="mt-3 text-sm font-medium text-[#143529]">
          {isCanceled || isExpired
            ? "Quer voltar a utilizar o Melhorano? Adquira uma nova licença para reativar seu acesso."
            : isServerTimeError
              ? "Se preferir, clique abaixo para tentar validar novamente agora."
              : "Ainda não concluiu a compra? Adquira sua licença anual com o mesmo e-mail desta conta."}
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          {isServerTimeError ? (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => void refetch()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
            >
              <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
              {isFetching ? "Tentando novamente..." : "Tentar novamente"}
            </button>
          ) : (
            <a
              href={CHECKOUT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackMetaInitiateCheckout()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1d4a3a]"
            >
              Reativar meu acesso <ExternalLink size={16} />
            </a>
          )}

          <button
            type="button"
            onClick={async () => {
              await signOut();
              window.location.href = "/login";
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#d6e0dc] px-4 py-2.5 text-xs font-medium text-[#5f726a] transition hover:bg-[#f6f8f7] hover:text-[#143529]"
          >
            <LogOut size={14} /> Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
}
