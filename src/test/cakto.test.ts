import { describe, expect, it, vi } from "vitest";
import {
  computeCaktoHmacHex,
  extractEligibleCaktoOrders,
  isTimestampWithinTolerance,
  processCaktoWebhookOrders,
  shouldSendActivationInvite,
  verifyCaktoSignature,
} from "@/domain/cakto";

const SECRET = "test_secret_123";
const PRODUCT_ID = "prod_melhorano_2027";

describe("Integração Cakto Webhook (helpers e segurança)", () => {
  it("valida assinatura HMAC-SHA256 válida com prefixo v1= e rejeita inválida, sem prefixo ou formato inválido", async () => {
    const now = 1700000000;
    const rawBody = JSON.stringify({ event: "purchase_approved", data: [] });
    const validHex = await computeCaktoHmacHex(SECRET, String(now), rawBody);

    expect(
      await verifyCaktoSignature({
        secret: SECRET,
        timestamp: String(now),
        signature: `v1=${validHex}`,
        rawBody,
        nowSeconds: now + 10,
      })
    ).toBe(true);

    // Assinatura sem prefixo v1= deve ser rejeitada
    expect(
      await verifyCaktoSignature({
        secret: SECRET,
        timestamp: String(now),
        signature: validHex,
        rawBody,
        nowSeconds: now + 10,
      })
    ).toBe(false);

    // Assinatura incorreta com prefixo v1=
    expect(
      await verifyCaktoSignature({
        secret: SECRET,
        timestamp: String(now),
        signature: `v1=${"0".repeat(64)}`,
        rawBody,
        nowSeconds: now + 10,
      })
    ).toBe(false);

    // Formato inválido
    expect(
      await verifyCaktoSignature({
        secret: SECRET,
        timestamp: String(now),
        signature: "v2=abc",
        rawBody,
        nowSeconds: now + 10,
      })
    ).toBe(false);
  });

  it("rejeita timestamp expirado (> 300s)", () => {
    const now = 1700000000;
    expect(isTimestampWithinTolerance(String(now - 299), now)).toBe(true);
    expect(isTimestampWithinTolerance(String(now - 301), now)).toBe(false);
    expect(isTimestampWithinTolerance(null, now)).toBe(false);
  });

  it("filtra apenas pedidos do produto Melhorano com status paid em purchase_approved (ignorando order bumps e outros produtos)", () => {
    const payload = {
      event: "purchase_approved",
      data: [
        { id: "ord-1", status: "paid", product: { id: PRODUCT_ID }, customer: { email: "a@b.com" } },
        { id: "ord-2", status: "paid", product: { id: "order_bump_xyz" }, customer: { email: "a@b.com" } },
        { id: "ord-3", status: "waiting_payment", product: { id: PRODUCT_ID }, customer: { email: "a@b.com" } },
      ],
    };

    const eligible = extractEligibleCaktoOrders(payload, PRODUCT_ID);
    expect(eligible).toHaveLength(1);
    expect(eligible[0]?.id).toBe("ord-1");
  });

  it("aceita data como objeto único e eventos de refund/chargeback", () => {
    const refundPayload = {
      event: "refund",
      data: { id: "ord-1", status: "refunded", product: { id: PRODUCT_ID } },
    };
    const chargebackPayload = {
      event: "chargeback",
      data: [{ id: "ord-2", status: "chargedback", product: { id: PRODUCT_ID } }],
    };

    expect(extractEligibleCaktoOrders(refundPayload, PRODUCT_ID)).toHaveLength(1);
    expect(extractEligibleCaktoOrders(chargebackPayload, PRODUCT_ID)).toHaveLength(1);
  });

  it("envia convite apenas quando pending_signup_or_verification e e-mail válido, ignorando duplicados e já ativados", () => {
    expect(shouldSendActivationInvite("pending_signup_or_verification", "novo@cliente.com")).toBe(true);
    expect(shouldSendActivationInvite("activated", "existente@cliente.com")).toBe(false);
    expect(shouldSendActivationInvite("duplicate_ignored", "novo@cliente.com")).toBe(false);
    expect(shouldSendActivationInvite("pending_signup_or_verification", "")).toBe(false);
  });

  it("processa compra aprovada de R$ 49,90 (4990 centavos), ignora order bump e envia convite para novo usuário", async () => {
    const callRpc = vi.fn().mockResolvedValue("pending_signup_or_verification");
    const inviteUser = vi.fn().mockResolvedValue(undefined);

    const results = await processCaktoWebhookOrders(
      {
        event: "purchase_approved",
        data: [
          { id: "ord-melhorano", status: "paid", amount: 49.9, product: { id: PRODUCT_ID }, customer: { email: "Novo@Cliente.com" } },
          { id: "ord-bump", status: "paid", amount: 19.9, product: { id: "order_bump_1" }, customer: { email: "Novo@Cliente.com" } },
        ],
      },
      PRODUCT_ID,
      { callRpc, inviteUser }
    );

    expect(callRpc).toHaveBeenCalledTimes(1);
    expect(callRpc).toHaveBeenCalledWith(
      expect.objectContaining({
        p_event_type: "purchase_approved",
        p_order_id: "ord-melhorano",
        p_customer_email: "novo@cliente.com",
        p_amount_cents: 4990,
      })
    );
    expect(inviteUser).toHaveBeenCalledWith("novo@cliente.com");
    expect(results).toEqual([{ orderId: "ord-melhorano", result: "pending_signup_or_verification", inviteAttempted: true }]);
  });

  it("preserva licença pendente mesmo se o envio do convite falhar", async () => {
    const callRpc = vi.fn().mockResolvedValue("pending_signup_or_verification");
    const inviteUser = vi.fn().mockRejectedValue(new Error("SMTP timeout"));

    const results = await processCaktoWebhookOrders(
      {
        event: "purchase_approved",
        data: { id: "ord-smtp-fail", status: "paid", amount: 49.9, product: { id: PRODUCT_ID }, customer: { email: "a@b.com" } },
      },
      PRODUCT_ID,
      { callRpc, inviteUser }
    );

    expect(results).toEqual([{ orderId: "ord-smtp-fail", result: "pending_signup_or_verification", inviteAttempted: true }]);
  });

  it("não reenvia convite em evento duplicado nem para usuário já ativado, e processa refund/chargeback", async () => {
    const callRpc = vi
      .fn()
      .mockResolvedValueOnce("duplicate_ignored")
      .mockResolvedValueOnce("activated")
      .mockResolvedValueOnce("revoked");
    const inviteUser = vi.fn();

    await processCaktoWebhookOrders(
      { event: "purchase_approved", data: { id: "ord-dup", status: "paid", amount: 49.9, product: { id: PRODUCT_ID }, customer: { email: "a@b.com" } } },
      PRODUCT_ID,
      { callRpc, inviteUser }
    );
    await processCaktoWebhookOrders(
      { event: "purchase_approved", data: { id: "ord-exist", status: "paid", amount: 49.9, product: { id: PRODUCT_ID }, customer: { email: "b@c.com" } } },
      PRODUCT_ID,
      { callRpc, inviteUser }
    );
    const refundRes = await processCaktoWebhookOrders(
      { event: "refund", data: { id: "ord-dup", status: "refunded", product: { id: PRODUCT_ID } } },
      PRODUCT_ID,
      { callRpc, inviteUser }
    );

    expect(inviteUser).not.toHaveBeenCalled();
    expect(refundRes[0]?.result).toBe("revoked");
  });
});
