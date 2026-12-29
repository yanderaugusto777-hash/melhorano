/**
 * Helpers puros para validação e processamento de webhooks da Cakto.
 */

export interface CaktoOrderItem {
  id: string;
  status?: string;
  amount?: number;
  product?: { id?: string; name?: string };
  customer?: { email?: string };
}

export interface CaktoWebhookPayload {
  event: string;
  data: CaktoOrderItem | CaktoOrderItem[];
}

export function isTimestampWithinTolerance(
  timestampHeader: string | null,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300
): boolean {
  if (!timestampHeader) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  return Math.abs(nowSeconds - ts) <= toleranceSeconds;
}

export async function computeCaktoHmacHex(
  secret: string,
  timestamp: string,
  rawBody: string
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA.length === 0 || normA.length !== normB.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

export function extractV1SignatureHex(signatureHeader: string | null): string | null {
  if (!signatureHeader) return null;
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith("v1=")) return null;
  const hex = trimmed.slice(3).trim();
  if (!/^[a-f0-9]{64}$/i.test(hex)) return null;
  return hex;
}

export async function verifyCaktoSignature(params: {
  secret: string;
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const receivedHex = extractV1SignatureHex(params.signature);
  if (!params.secret || !receivedHex || !isTimestampWithinTolerance(params.timestamp, params.nowSeconds)) {
    return false;
  }
  const expected = await computeCaktoHmacHex(params.secret, params.timestamp!, params.rawBody);
  return timingSafeEqualHex(expected, receivedHex);
}

export function shouldSendActivationInvite(rpcResult: string, customerEmail?: string | null): boolean {
  return rpcResult === "pending_signup_or_verification" && Boolean(customerEmail && customerEmail.trim().length > 0);
}

export function extractEligibleCaktoOrders(
  payload: CaktoWebhookPayload,
  targetProductId: string
): CaktoOrderItem[] {
  if (!payload || !payload.event || !payload.data) return [];
  const items = Array.isArray(payload.data) ? payload.data : [payload.data];

  return items.filter((item) => {
    if (!item?.id || item.product?.id !== targetProductId) return false;
    if (payload.event === "purchase_approved") {
      return item.status === "paid";
    }
    return payload.event === "refund" || payload.event === "chargeback";
  });
}
