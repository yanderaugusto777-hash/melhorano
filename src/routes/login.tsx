import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Leaf, Loader2 } from "lucide-react";
import {
  resetPasswordForEmail,
  signInWithEmail,
  signUpWithEmail,
} from "@/services/auth.service";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Entrar — Melhorano" }],
  }),
  component: LoginPage,
});

type AuthMode = "login" | "signup" | "reset";

function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      if (mode === "login") {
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
        </h1>
        <p className="mt-1.5 text-sm text-[#5f726a]">
          {mode === "login" && "Seu dinheiro com mais clareza e tranquilidade."}
          {mode === "signup" && "Comece a organizar suas finanças em poucos segundos."}
          {mode === "reset" && "Informe seu e-mail para receber o link de redefinição."}
        </p>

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

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#143529]">E-mail</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="w-full rounded-xl border border-[#d6e0dc] px-3.5 py-2.5 text-sm outline-none focus:border-[#143529]"
            />
          </div>

          {mode !== "reset" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#143529]">Senha</label>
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

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#143529] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1d4a3a] disabled:opacity-60"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {mode === "login" && "Entrar"}
            {mode === "signup" && "Criar conta"}
            {mode === "reset" && "Enviar link"}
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
          ) : (
            <button type="button" onClick={() => setMode("login")} className="font-medium text-[#143529] hover:underline">
              Voltar para o login
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
