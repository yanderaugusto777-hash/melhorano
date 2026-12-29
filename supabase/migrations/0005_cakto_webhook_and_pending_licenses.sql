-- 0005_cakto_webhook_and_pending_licenses.sql
-- Integração Cakto: máquina de estados por pedido, licenças pendentes e ativação atômica.

-- 1. Máquina de estados por pedido Cakto (impede ativação tardia após reembolso/chargeback)
CREATE TABLE IF NOT EXISTS public.cakto_order_states (
  provider_order_id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('approved', 'refunded', 'chargeback')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.cakto_order_states ENABLE ROW LEVEL SECURITY;

-- 2. Licenças pendentes para compras anteriores ao cadastro ou com e-mail ainda não verificado
CREATE TABLE IF NOT EXISTS public.pending_licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  product_code TEXT NOT NULL DEFAULT 'melhorano_annual',
  amount_cents BIGINT NOT NULL CHECK (amount_cents >= 0),
  provider TEXT NOT NULL DEFAULT 'cakto',
  provider_transaction_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'canceled')),
  claimed_workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pending_licenses_email_status
  ON public.pending_licenses (LOWER(email), status);

ALTER TABLE public.pending_licenses ENABLE ROW LEVEL SECURITY;

-- 3. Função auxiliar para reivindicar licenças pendentes quando o e-mail estiver verificado
CREATE OR REPLACE FUNCTION public.claim_pending_licenses_for_user(
  p_user_id UUID,
  p_email TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workspace_id UUID;
  v_pending RECORD;
  v_latest_until TIMESTAMPTZ;
  v_valid_from TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL OR p_email IS NULL OR p_email = '' THEN
    RETURN;
  END IF;

  SELECT id INTO v_workspace_id
  FROM public.workspaces
  WHERE owner_id = p_user_id
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_workspace_id IS NULL THEN
    RETURN;
  END IF;

  -- Lock transacional por workspace contra concorrência
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_workspace_id::text));

  FOR v_pending IN
    SELECT *
    FROM public.pending_licenses
    WHERE LOWER(email) = LOWER(p_email)
      AND status = 'pending'
    ORDER BY created_at ASC
    FOR UPDATE
  LOOP
    SELECT MAX(valid_until) INTO v_latest_until
    FROM public.workspace_licenses
    WHERE workspace_id = v_workspace_id
      AND status = 'active'
      AND valid_until > NOW();

    v_valid_from := GREATEST(COALESCE(v_latest_until, NOW()), NOW());

    INSERT INTO public.workspace_licenses (
      workspace_id,
      product_code,
      amount_cents,
      status,
      valid_from,
      valid_until,
      activated_at,
      payment_provider,
      provider_transaction_id
    )
    VALUES (
      v_workspace_id,
      v_pending.product_code,
      v_pending.amount_cents,
      'active',
      v_valid_from,
      v_valid_from + INTERVAL '12 months',
      NOW(),
      v_pending.provider,
      v_pending.provider_transaction_id
    )
    ON CONFLICT (provider_transaction_id) DO NOTHING;

    UPDATE public.pending_licenses
    SET status = 'claimed',
        claimed_workspace_id = v_workspace_id,
        claimed_at = NOW()
    WHERE id = v_pending.id;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_pending_licenses_for_user(UUID, TEXT) FROM PUBLIC;

-- 4. Atualiza handle_new_user para reivindicar licenças pendentes apenas se e-mail já estiver verificado
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_workspace_id UUID;
  v_full_name TEXT;
BEGIN
  v_full_name := COALESCE(NEW.raw_user_meta_data->>'full_name', SPLIT_PART(NEW.email, '@', 1));

  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (NEW.id, v_full_name, NEW.raw_user_meta_data->>'avatar_url')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.workspaces (name, type, owner_id)
  VALUES ('Meu espaço financeiro', 'individual', NEW.id)
  RETURNING id INTO v_workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_workspace_id, NEW.id, 'owner')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  IF NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM public.claim_pending_licenses_for_user(NEW.id, NEW.email);
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger para reivindicar licenças quando o usuário confirmar o e-mail posteriormente
CREATE OR REPLACE FUNCTION public.handle_user_email_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    PERFORM public.claim_pending_licenses_for_user(NEW.id, NEW.email);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_user_email_confirmed();

-- 5. RPC atômica para processar pedidos do webhook Cakto (exclusiva para service_role)
CREATE OR REPLACE FUNCTION public.process_cakto_order(
  p_event_type TEXT,
  p_order_id TEXT,
  p_customer_email TEXT,
  p_amount_cents BIGINT,
  p_payload JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_event_key TEXT;
  v_inserted_event UUID;
  v_current_state TEXT;
  v_user_id UUID;
  v_email_confirmed TIMESTAMPTZ;
  v_workspace_id UUID;
  v_latest_until TIMESTAMPTZ;
  v_valid_from TIMESTAMPTZ;
BEGIN
  IF p_event_type IS NULL OR p_order_id IS NULL OR p_order_id = '' THEN
    RAISE EXCEPTION 'Evento ou ID do pedido inválido.';
  END IF;

  v_event_key := p_event_type || ':' || p_order_id;

  -- Idempotência por (provider, event_type:order_id)
  INSERT INTO public.payment_events (provider, provider_event_id, event_type, payload)
  VALUES ('cakto', v_event_key, p_event_type, COALESCE(p_payload, '{}'::jsonb))
  ON CONFLICT (provider, provider_event_id) DO NOTHING
  RETURNING id INTO v_inserted_event;

  IF v_inserted_event IS NULL THEN
    RETURN 'duplicate_ignored';
  END IF;

  SELECT state INTO v_current_state
  FROM public.cakto_order_states
  WHERE provider_order_id = p_order_id
  FOR UPDATE;

  IF p_event_type IN ('refund', 'chargeback') THEN
    INSERT INTO public.cakto_order_states (provider_order_id, state, updated_at)
    VALUES (
      p_order_id,
      CASE WHEN p_event_type = 'refund' THEN 'refunded' ELSE 'chargeback' END,
      NOW()
    )
    ON CONFLICT (provider_order_id) DO UPDATE
      SET state = EXCLUDED.state,
          updated_at = NOW();

    -- Cancela apenas a licença específica desta transação
    UPDATE public.workspace_licenses
    SET status = 'canceled',
        updated_at = NOW()
    WHERE provider_transaction_id = p_order_id
      AND status <> 'canceled';

    UPDATE public.pending_licenses
    SET status = 'canceled'
    WHERE provider_transaction_id = p_order_id
      AND status = 'pending';

    UPDATE public.payment_events SET processed_at = NOW() WHERE id = v_inserted_event;
    RETURN 'revoked';
  END IF;

  IF p_event_type = 'purchase_approved' THEN
    -- Se já chegou reembolso/chargeback antes, não reativa
    IF v_current_state IN ('refunded', 'chargeback') THEN
      UPDATE public.payment_events SET processed_at = NOW() WHERE id = v_inserted_event;
      RETURN 'blocked_already_revoked';
    END IF;

    INSERT INTO public.cakto_order_states (provider_order_id, state, updated_at)
    VALUES (p_order_id, 'approved', NOW())
    ON CONFLICT (provider_order_id) DO NOTHING;

    IF p_customer_email IS NULL OR p_customer_email = '' THEN
      RAISE EXCEPTION 'E-mail do comprador ausente no pedido %.', p_order_id;
    END IF;

    SELECT id, email_confirmed_at
    INTO v_user_id, v_email_confirmed
    FROM auth.users
    WHERE LOWER(email) = LOWER(p_customer_email)
    LIMIT 1;

    -- Se usuário existe e e-mail está verificado, ativa/estende no workspace
    IF v_user_id IS NOT NULL AND v_email_confirmed IS NOT NULL THEN
      SELECT id INTO v_workspace_id
      FROM public.workspaces
      WHERE owner_id = v_user_id
      ORDER BY created_at ASC
      LIMIT 1;

      IF v_workspace_id IS NOT NULL THEN
        PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_workspace_id::text));

        SELECT MAX(valid_until) INTO v_latest_until
        FROM public.workspace_licenses
        WHERE workspace_id = v_workspace_id
          AND status = 'active'
          AND valid_until > NOW();

        v_valid_from := GREATEST(COALESCE(v_latest_until, NOW()), NOW());

        INSERT INTO public.workspace_licenses (
          workspace_id,
          product_code,
          amount_cents,
          status,
          valid_from,
          valid_until,
          activated_at,
          payment_provider,
          provider_transaction_id
        )
        VALUES (
          v_workspace_id,
          'melhorano_annual',
          COALESCE(p_amount_cents, 4990),
          'active',
          v_valid_from,
          v_valid_from + INTERVAL '12 months',
          NOW(),
          'cakto',
          p_order_id
        )
        ON CONFLICT (provider_transaction_id) DO NOTHING;

        UPDATE public.payment_events SET processed_at = NOW() WHERE id = v_inserted_event;
        RETURN 'activated';
      END IF;
    END IF;

    -- Usuário ainda não existe ou e-mail não verificado: salva como pendente
    INSERT INTO public.pending_licenses (
      email,
      product_code,
      amount_cents,
      provider,
      provider_transaction_id,
      status
    )
    VALUES (
      LOWER(p_customer_email),
      'melhorano_annual',
      COALESCE(p_amount_cents, 4990),
      'cakto',
      p_order_id,
      'pending'
    )
    ON CONFLICT (provider_transaction_id) DO NOTHING;

    UPDATE public.payment_events SET processed_at = NOW() WHERE id = v_inserted_event;
    RETURN 'pending_signup_or_verification';
  END IF;

  RETURN 'ignored_event';
END;
$$;

REVOKE ALL ON FUNCTION public.process_cakto_order(TEXT, TEXT, TEXT, BIGINT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_cakto_order(TEXT, TEXT, TEXT, BIGINT, JSONB) TO service_role;
