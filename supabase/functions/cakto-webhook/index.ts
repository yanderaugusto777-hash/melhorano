import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TOLERANCE_SECONDS = 300;

function isTimestampWithinTolerance(timestampHeader: string | null): boolean {
  if (!timestampHeader) return false;
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || ts <= 0) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return Math.abs(nowSeconds - ts) <= TOLERANCE_SECONDS;
}

async function computeHmacHex(secret: string, timestamp: string, rawBody: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function extractV1SignatureHex(signatureHeader: string | null): string | null {
  if (!signatureHeader) return null;
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith("v1=")) return null;
  const hex = trimmed.slice(3).trim();
  if (!/^[a-f0-9]{64}$/i.test(hex)) return null;
  return hex;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (normA.length === 0 || normA.length !== normB.length) return false;
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  const webhookSecret = Deno.env.get("CAKTO_WEBHOOK_SECRET");
  const targetProductId = Deno.env.get("CAKTO_PRODUCT_ID");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!webhookSecret || !targetProductId || !supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Server misconfigured" }), { status: 500 });
  }

  const timestamp = req.headers.get("X-Cakto-Timestamp");
  const signature = req.headers.get("X-Cakto-Signature");
  const rawBody = await req.text();

  const receivedHex = extractV1SignatureHex(signature);
  if (!receivedHex || !isTimestampWithinTolerance(timestamp)) {
    return new Response(JSON.stringify({ error: "Invalid or expired timestamp" }), { status: 401 });
  }

  const expectedSig = await computeHmacHex(webhookSecret, timestamp!, rawBody);
  if (!timingSafeEqualHex(expectedSig, receivedHex)) {
    return new Response(JSON.stringify({ error: "Invalid signature" }), { status: 401 });
  }

  let payload: { event?: string; data?: unknown };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  if (!payload?.event || !payload?.data) {
    return new Response(JSON.stringify({ error: "Invalid payload structure" }), { status: 400 });
  }

  const items = Array.isArray(payload.data) ? payload.data : [payload.data];
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const results: Array<{ orderId: string; result: string }> = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const order = item as {
      id?: string;
      status?: string;
      amount?: number;
      product?: { id?: string };
      customer?: { email?: string };
    };

    if (!order.id || order.product?.id !== targetProductId) {
      continue;
    }

    if (payload.event === "purchase_approved" && order.status !== "paid") {
      continue;
    }

    if (!["purchase_approved", "refund", "chargeback"].includes(payload.event)) {
      continue;
    }

    const amountCents = typeof order.amount === "number" ? Math.round(order.amount * 100) : 4990;

    const { data, error } = await supabase.rpc("process_cakto_order", {
      p_event_type: payload.event,
      p_order_id: order.id,
      p_customer_email: order.customer?.email ?? "",
      p_amount_cents: amountCents,
      p_payload: order,
    });

    if (error) {
      return new Response(JSON.stringify({ error: "Processing failed" }), { status: 500 });
    }

    const resultStr = String(data);
    const customerEmail = order.customer?.email?.trim().toLowerCase();

    // Envia convite apenas na primeira aprovação pendente; falhas de e-mail não desfazem a licença
    if (resultStr === "pending_signup_or_verification" && customerEmail) {
      try {
        await supabase.auth.admin.inviteUserByEmail(customerEmail, {
          redirectTo: "https://melhorano.pages.dev/login",
        });
      } catch {
        // Licença pendente já está salva e recuperável; não falhar o webhook por erro de e-mail
      }
    }

    results.push({ orderId: order.id, result: resultStr });
  }

  return new Response(JSON.stringify({ ok: true, processed: results }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
