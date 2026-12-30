import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Leaf, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import {
  resetPasswordForEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  updateUserPassword,
  validatePasswordSetup,
} from "@/services/auth.service";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { compra?: string } => ({
    ...(typeof search["compra"] === "string" ? { compra: search["compra"] } : {}),
  }),
  head: () => ({
    meta: [{ title: "Entrar — Melhorano" }],
  }),
  component: LoginPage,
});

type AuthMode = "login" | "signup" | "reset" | "set_password" | "onboarding_email" | "onboarding_password";

function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const searchParams = Route.useSearch();
  const purchaseApproved = searchParams.compra === "aprovada";
  const [mode, setMode] = useState<AuthMode>(purchaseApproved ? "onboarding_email" : "login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash;
    const search = window.location.search;
    const isInviteOrRecovery =
      hash.includes("type=invite") ||
      hash.includes("type=recovery") ||
      search.includes("type=invite") ||
      search.includes("type=recovery");

    if (hash.includes("error=")) {
      setError("O link de acesso expirou ou é inválido. Solicite um novo link.");
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (isInviteOrRecovery && session)) {
        setMode("set_password");
        setError(null);
      }
    });

    if (isInviteOrRecovery) {
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session) {
          setMode("set_password");
        }
      });
    }

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      if (mode === "onboarding_email") {
        if (!email.trim() || !email.includes("@")) {
          setError("Informe um e-mail válido utilizado na compra.");
          setLoading(false);
          return;
        }
        setMode("onboarding_password");
        setLoading(false);
        return;
      } else if (mode === "onboarding_password") {
        const validationError = validatePasswordSetup(password, confirmPassword);
        if (validationError) {
          setError(validationError);
          setLoading(false);
          return;
        }
        const res = await signUpWithEmail(email, password, email.split("@")[0] || "Cliente");
        if (!res.session) {
          await signInWithEmail(email, password);
        }
        await queryClient.invalidateQueries({ queryKey: ["user-context"] });
        await navigate({ to: "/" });
      } else if (mode === "set_password") {
        const validationError = validatePasswordSetup(password, confirmPassword);
        if (validationError) {
          setError(validationError);
          setLoading(false);
          return;
        }
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) {
          setError("Sessão inválida ou expirada. Solicite um novo link.");
          setLoading(false);
          return;
        }
        await updateUserPassword(password);
        await navigate({ to: "/" });
      } else if (mode === "login") {
        await signInWithEmail(email, password);
        await navigate({ to: "/" });
      } else if (mode === "signup") {
        await signUpWithEmail(email, password, fullName);
        setMessage("Conta criada! Verifique seu e-mail ou faça login.");
        setMode("login");
      } else {
        await resetPasswordForEmail(email);
        setMessage("Enviamos um link de recuperação para o seu e-mail.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao autenticar.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar com Google.");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#e3e9e6] bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5 text-xl font-bold text-[#143529]">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#143529] text-white">
            <Leaf size={20} strokeWidth={2.2} />
          </span>
          melhorano<span className="text-[#2f9e66]">.</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[#143529]">
          {mode === "login" && "Acesse seu espaço financeiro"}
          {mode === "signup" && "Crie sua conta"}
          {mode === "reset" && "Recuperar senha"}
          {mode === "set_password" && "Defina sua senha"}
          {(mode === "onboarding_email" || mode === "onboarding_password") && "Bem-vindo ao Melhorano"}
        </h1>
        <p className="mt-1.5 text-sm text-[#5f726a]">
          {mode === "login" && "Seu dinheiro com mais clareza e tranquilidade."}
          {mode === "signup" && "Comece a organizar suas finanças em poucos segundos."}
          {mode === "reset" && "Informe seu e-mail para receber o link de redefinição."}
          {mode === "set_password" && "Crie uma senha segura para acessar sua conta."}
          {mode === "onboarding_email" && "Sua compra foi aprovada! Escolha como deseja acessar sua conta."}
          {mode === "onboarding_password" && `Crie uma senha para acessar com ${email}.`}
        </p>

        {(purchaseApproved || mode === "onboarding_email" || mode === "onboarding_password") && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-relaxed text-emerald-900">
            <strong>Compra aprovada!</strong> Utilize o <strong>mesmo e-mail informado no checkout</strong> para liberar seus 12 meses de acesso.
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        )}

        {mode !== "reset" && mode !== "set_password" && mode !== "onboarding_password" && (
          <div className="mt-6">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#d6e0dc] bg-white px-4 py-2.5 text-sm font-medium text-[#143529] transition hover:bg-[#f6f8f7] disabled:opacity-60"
            >
              Continuar com Google
            </button>
            <div className="my-4 flex items-center gap-3 text-xs text-[#8a9b94]">
              <span className="h-px flex-1 bg-[#e3e9e6]" />
              ou com e-mail
              <span className="h-px flex-1 bg-[#e3e9e6]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode === "signup" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#143529]">Nome completo</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex: Ana Costa"
                className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
              />
            </div>
          )}

          {mode !== "set_password" && mode !== "onboarding_password" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#143529]">
                {mode === "onboarding_email" ? "Continuar com e-mail da compra" : "E-mail"}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
              />
            </div>
          )}

          {mode !== "reset" && mode !== "onboarding_email" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#143529]">
                {mode === "set_password" || mode === "onboarding_password" ? "Crie sua senha" : "Senha"}
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
              />
            </div>
          )}

          {(mode === "set_password" || mode === "onboarding_password") && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#143529]">Confirmar senha</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a senha"
                className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {mode === "login" && "Entrar"}
            {mode === "signup" && "Criar conta"}
            {mode === "reset" && "Enviar link"}
            {mode === "set_password" && "Definir minha senha"}
            {mode === "onboarding_email" && "Continuar"}
            {mode === "onboarding_password" && "Finalizar cadastro"}
          </button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5f726a]">
          {mode === "login" ? (
            <>
              <button type="button" onClick={() => setMode("signup")} className="font-medium text-[#143529] hover:underline">
                Criar uma conta
              </button>
              <button type="button" onClick={() => setMode("reset")} className="hover:underline">
                Esqueci minha senha
              </button>
            </>
          ) : mode === "onboarding_password" ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode("onboarding_email");
                }}
                className="font-medium text-[#143529] hover:underline"
              >
                Alterar e-mail
              </button>
              <button type="button" onClick={() => setMode("login")} className="hover:underline">
                Já tenho conta (entrar)
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setMode("login")} className="font-medium text-[#143529] hover:underline">
              {mode === "onboarding_email" ? "Já tenho conta (entrar)" : "Voltar para o login"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
