-- 0004_atomic_card_statement_payment.sql
-- Torna o pagamento de fatura de cartão atômico, com locks explícitos e search_path vazio.

DROP FUNCTION IF EXISTS public.pay_card_statement(
  UUID, UUID, TEXT, UUID, TEXT, BIGINT, UUID[], DATE
);

CREATE OR REPLACE FUNCTION public.pay_card_statement(
  p_workspace_id UUID,
  p_credit_card_id UUID,
  p_account_id UUID,
  p_year_month TEXT,
  p_payment_date DATE
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_card_name TEXT;
  v_total_cents BIGINT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  IF p_workspace_id IS NULL OR p_credit_card_id IS NULL OR p_account_id IS NULL
     OR p_year_month IS NULL OR p_payment_date IS NULL THEN
    RAISE EXCEPTION 'Parâmetros obrigatórios não informados.';
  END IF;

  IF p_year_month !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Competência da fatura inválida. Use o formato YYYY-MM.';
  END IF;

  IF NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Acesso negado ao espaço financeiro.';
  END IF;

  IF NOT public.has_active_license(p_workspace_id) THEN
    RAISE EXCEPTION 'Licença inativa. Ative sua licença anual para registrar pagamentos.';
  END IF;

  -- Lock explícito no cartão para evitar alterações concorrentes
  SELECT name INTO v_card_name
  FROM public.credit_cards
  WHERE id = p_credit_card_id
    AND workspace_id = p_workspace_id
    AND is_active = TRUE
  FOR UPDATE;

  IF v_card_name IS NULL THEN
    RAISE EXCEPTION 'Cartão inválido, inativo ou não pertence ao espaço financeiro.';
  END IF;

  -- Lock explícito na conta de pagamento
  PERFORM 1
  FROM public.accounts
  WHERE id = p_account_id
    AND workspace_id = p_workspace_id
    AND is_active = TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conta de pagamento inválida, inativa ou não pertence ao espaço financeiro.';
  END IF;

  -- 1. Quita apenas parcelas pendentes deste cartão e deste mês, calculando o total real no banco
  WITH updated AS (
    UPDATE public.installments i
    SET status = 'paid',
        paid_at = p_payment_date
    FROM public.installment_plans p
    WHERE i.plan_id = p.id
      AND i.workspace_id = p_workspace_id
      AND p.workspace_id = p_workspace_id
      AND p.credit_card_id = p_credit_card_id
      AND pg_catalog.to_char(i.due_date, 'YYYY-MM') = p_year_month
      AND i.status = 'pending'
    RETURNING i.amount_cents
  )
  SELECT COALESCE(SUM(amount_cents), 0) INTO v_total_cents FROM updated;

  IF v_total_cents <= 0 THEN
    RAISE EXCEPTION 'Nenhuma parcela pendente encontrada para esta fatura.';
  END IF;

  -- 2. Registra a saída efetiva na conta bancária (UNIQUE(workspace_id, idempotency_key) garante rollback em duplicidade)
  INSERT INTO public.transactions (
    workspace_id,
    account_id,
    credit_card_id,
    created_by,
    kind,
    description,
    amount_cents,
    competence_date,
    paid_at,
    status,
    idempotency_key
  )
  VALUES (
    p_workspace_id,
    p_account_id,
    p_credit_card_id,
    auth.uid(),
    'expense',
    'Pagamento fatura ' || v_card_name || ' (' || p_year_month || ')',
    v_total_cents,
    p_payment_date,
    p_payment_date,
    'paid',
    'statement-' || p_credit_card_id::text || '-' || p_year_month
  );

  RETURN v_total_cents;
END;
$$;

REVOKE ALL ON FUNCTION public.pay_card_statement(UUID, UUID, UUID, TEXT, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_card_statement(UUID, UUID, UUID, TEXT, DATE) TO authenticated;
