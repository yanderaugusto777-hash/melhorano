import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { AlertTriangle, ExternalLink, Lock, LogOut } from "lucide-react";
import { fetchUserContext, signOut } from "@/services/auth.service";
import { isLicenseActive } from "@/types/database";

const CHECKOUT_URL = "https://pay.cakto.com.br/3f7qjvq_1582794?sck=pagina-de-vendas";

export function LicenseBlockedModal() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const { data: userContext, isLoading } = useQuery({
    queryKey: ["user-context"],
    queryFn: fetchUserContext,
    retry: false,
  });

  if (pathname === "/login" || isLoading || !userContext) {
    return null;
  }

  const license = userContext.license;
  if (isLicenseActive(license)) {
    return null;
  }

  const isCanceled = license?.status === "canceled";
  const isExpired =
    license?.status === "expired" ||
    (license?.status === "active" && license.valid_until && new Date(license.valid_until) <= new Date());

  const title = isCanceled
    ? "Seu acesso ao Melhorano foi encerrado."
    : isExpired
      ? "Sua licença anual expirou."
      : "Nenhuma licença ativa encontrada.";

  const description = isCanceled
    ? "O acesso ao seu espaço financeiro está temporariamente bloqueado porque sua licença foi cancelada ou reembolsada. Seus dados permanecem preservados conforme a política de retenção do Melhorano."
    : isExpired
      ? "O período de 12 meses da sua licença anual terminou. Seus dados históricos continuam preservados com segurança."
      : "Para criar e editar lançamentos, contas ou cartões, conclua a compra da sua licença anual com o mesmo e-mail desta conta.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="license-blocked-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#e3e9e6] bg-white p-7 shadow-2xl">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          {isCanceled ? <Lock size={22} /> : <AlertTriangle size={22} />}
        </div>

        <h2 id="license-blocked-title" className="text-xl font-bold tracking-tight text-[#143529]">
          {title}
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5f726a]">{description}</p>
        <p className="mt-3 text-sm font-medium text-[#143529]">
          Quer voltar a utilizar o Melhorano? Adquira uma nova licença para reativar seu acesso.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={CHECKOUT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1d4a3a]"
          >
            Reativar meu acesso <ExternalLink size={16} />
          </a>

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
