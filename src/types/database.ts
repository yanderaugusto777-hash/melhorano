export type WorkspaceType = "individual" | "shared";
export type WorkspaceRole = "owner" | "member";
export type LicenseStatus = "pending" | "active" | "expired" | "canceled";

export interface Profile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  preferences: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  type: WorkspaceType;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceLicense {
  id: string;
  workspace_id: string;
  product_code: string;
  amount_cents: number;
  status: LicenseStatus;
  valid_from: string | null;
  valid_until: string | null;
  purchased_at: string;
  activated_at: string | null;
  payment_provider: string | null;
  provider_transaction_id: string | null;
}

export function getServerNowDate(serverNowOffsetMs: number | null | undefined, clientNowMs = Date.now()): Date | null {
  if (serverNowOffsetMs === null || serverNowOffsetMs === undefined || !Number.isFinite(serverNowOffsetMs)) {
    return null;
  }
  return new Date(clientNowMs + serverNowOffsetMs);
}

export function isLicenseActive(license: WorkspaceLicense | null, now: Date | null = new Date()): boolean {
  if (!license || !now || license.status !== "active") return false;
  if (!license.valid_from || !license.valid_until) return false;
  const from = new Date(license.valid_from).getTime();
  const until = new Date(license.valid_until).getTime();
  const current = now.getTime();
  return current >= from && current < until;
}
