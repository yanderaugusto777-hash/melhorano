-- 0010_planning_income_expense.sql
-- Evolução de Compromissos para Planejamento Financeiro (rendas e despesas recorrentes).

ALTER TABLE public.commitments
  ADD COLUMN IF NOT EXISTS direction TEXT NOT NULL DEFAULT 'expense'
  CHECK (direction IN ('income', 'expense'));

CREATE INDEX IF NOT EXISTS idx_commitments_workspace_direction
  ON public.commitments (workspace_id, direction, is_active);

CREATE OR REPLACE FUNCTION public.confirm_commitment_occurrence(
  p_occurrence_id UUID,
  p_account_id UUID DEFAULT NULL,
  p_amount_cents BIGINT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_occ RECORD;
  v_commitment RECORD;
  v_final_amount BIGINT;
  v_tx_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  SELECT * INTO v_occ
  FROM public.commitment_occurrences
  WHERE id = p_occurrence_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ocorrência não encontrada.';
  END IF;

  IF NOT public.is_workspace_member(v_occ.workspace_id) THEN
    RAISE EXCEPTION 'Acesso negado ao espaço financeiro.';
  END IF;

  IF NOT public.has_active_license(v_occ.workspace_id) THEN
    RAISE EXCEPTION 'Licença inativa ou expirada.';
  END IF;

  IF v_occ.status <> 'pending' THEN
    RAISE EXCEPTION 'Esta ocorrência já foi confirmada ou cancelada.';
  END IF;

  SELECT * INTO v_commitment
  FROM public.commitments
  WHERE id = v_occ.commitment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Planejamento associado não encontrado.';
  END IF;

  IF v_commitment.direction = 'income' AND p_account_id IS NULL THEN
    RAISE EXCEPTION 'Selecione a conta de destino para confirmar o recebimento.';
  END IF;

  IF p_account_id IS NOT NULL THEN
    PERFORM 1
    FROM public.accounts
    WHERE id = p_account_id
      AND workspace_id = v_occ.workspace_id
      AND is_active = TRUE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Conta selecionada não encontrada ou inativa.';
    END IF;
  END IF;

  v_final_amount := COALESCE(p_amount_cents, v_occ.amount_cents);
  IF v_final_amount <= 0 THEN
    RAISE EXCEPTION 'O valor deve ser maior que zero.';
  END IF;

  INSERT INTO public.transactions (
    workspace_id,
    account_id,
    kind,
    description,
    amount_cents,
    competence_date,
    due_date,
    paid_at,
    status,
    created_by
  )
  VALUES (
    v_occ.workspace_id,
    p_account_id,
    v_commitment.direction,
    v_commitment.description,
    v_final_amount,
    v_occ.due_date,
    v_occ.due_date,
    NOW(),
    'paid',
    auth.uid()
  )
  RETURNING id INTO v_tx_id;

  UPDATE public.commitment_occurrences
  SET status = 'paid',
      amount_cents = v_final_amount,
      paid_at = NOW(),
      transaction_id = v_tx_id
  WHERE id = v_occ.id;

  RETURN v_tx_id;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_commitment_occurrence(UUID, UUID, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.confirm_commitment_occurrence(UUID, UUID, BIGINT) TO authenticated;

-- Wrapper de compatibilidade para pay_commitment_occurrence
DROP FUNCTION IF EXISTS public.pay_commitment_occurrence(UUID, DATE, UUID, UUID);

CREATE OR REPLACE FUNCTION public.pay_commitment_occurrence(
  p_occurrence_id UUID,
  p_due_date DATE,
  p_account_id UUID,
  p_transaction_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN public.confirm_commitment_occurrence(p_occurrence_id, p_account_id, NULL);
END;
$$;

REVOKE ALL ON FUNCTION public.pay_commitment_occurrence(UUID, DATE, UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pay_commitment_occurrence(UUID, DATE, UUID, UUID) TO authenticated;
