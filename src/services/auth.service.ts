import { supabase } from "@/lib/supabase/client";
import type { Profile, Workspace, WorkspaceLicense } from "@/types/database";

export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/`,
    },
  });
  if (error) throw error;
}

export async function signUpWithEmail(email: string, password: string, fullName: string) {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { full_name: fullName },
    },
  });
  if (error) {
    if (error.message.toLowerCase().includes("already registered")) {
      throw new Error("Este e-mail já possui uma conta. Entre com Google ou com sua senha.");
    }
    throw error;
  }
  // Quando o e-mail já existe (ex: conta Google), o Supabase pode retornar identities vazio sem erro
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("Este e-mail já possui uma conta. Entre com Google ou faça login com sua senha.");
  }
  return data;
}

export async function resetPasswordForEmail(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
}

export function validatePasswordSetup(password: string, confirmPassword: string): string | null {
  if (password.length < 6) {
    return "A senha deve ter pelo menos 6 caracteres.";
  }
  if (password !== confirmPassword) {
    return "As senhas não coincidem.";
  }
  return null;
}

export async function updateUserPassword(password: string) {
  const { data, error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  return data;
}

export async function updateProfileName(fullName: string): Promise<void> {
  const trimmed = fullName.trim();
  if (!trimmed) {
    throw new Error("Informe como você gostaria de ser chamado.");
  }
  if (trimmed.length > 80) {
    throw new Error("O nome deve ter no máximo 80 caracteres.");
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;

  const user = sessionData.session?.user;
  if (!user) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: trimmed })
    .eq("id", user.id);

  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export interface UserContext {
  userId: string;
  email: string;
  profile: Profile | null;
  workspace: Workspace | null;
  license: WorkspaceLicense | null;
  serverNowOffsetMs: number | null;
  serverTimeError: boolean;
}

const SERVER_OFFSET_MAX_AGE_MS = 5 * 60 * 1000;
let lastValidServerOffset: { offsetMs: number; fetchedAtMs: number } | null = null;

export async function fetchUserContext(): Promise<UserContext | null> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;

  const user = sessionData.session?.user;
  if (!user) return null;

  const [{ data: profile }, { data: members }, { data: serverNowData }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("workspace_members")
      .select("workspace_id, workspaces(*)")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle(),
    supabase.rpc("get_server_now"),
  ]);

  const nowMs = Date.now();
  const serverMs = typeof serverNowData === "string" ? new Date(serverNowData).getTime() : NaN;
  let serverNowOffsetMs: number | null = null;
  let serverTimeError = false;

  if (Number.isFinite(serverMs)) {
    serverNowOffsetMs = serverMs - nowMs;
    lastValidServerOffset = { offsetMs: serverNowOffsetMs, fetchedAtMs: nowMs };
  } else if (lastValidServerOffset && nowMs - lastValidServerOffset.fetchedAtMs <= SERVER_OFFSET_MAX_AGE_MS) {
    serverNowOffsetMs = lastValidServerOffset.offsetMs;
  } else {
    serverTimeError = true;
  }

  const workspace = (members?.workspaces as unknown as Workspace) ?? null;

  let license: WorkspaceLicense | null = null;
  if (workspace) {
    const { data: licenseData } = await supabase
      .from("workspace_licenses")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("valid_until", { ascending: false })
      .limit(1)
      .maybeSingle();
    license = (licenseData as WorkspaceLicense) ?? null;
  }

  return {
    userId: user.id,
    email: user.email ?? "",
    profile: (profile as Profile) ?? null,
    workspace,
    license,
    serverNowOffsetMs,
    serverTimeError,
  };
}
