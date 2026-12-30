-- Migration 0008: Módulo de Compromissos (commitments + commitment_occurrences + RPC atômica)
CREATE TABLE IF NOT EXISTS public.commitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  commitment_type TEXT NOT NULL CHECK (commitment_type IN ('recurring', 'debt', 'one_time')),
  frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly', 'weekly', 'yearly', 'one_time')),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  total_amount_cents BIGINT CHECK (total_amount_cents IS NULL OR total_amount_cents > 0),
  due_day SMALLINT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  account_id UUID REFERENCES public.accounts(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitments_workspace ON public.commitments(workspace_id, is_active);

CREATE TRIGGER trg_commitments_updated_at
  BEFORE UPDATE ON public.commitments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.commitment_occurrences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  commitment_id UUID NOT NULL REFERENCES public.commitments(id) ON DELETE CASCADE,
  installment_number SMALLINT CHECK (installment_number IS NULL OR installment_number > 0),
  due_date DATE NOT NULL,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'canceled')),
  paid_at DATE,
  transaction_id UUID UNIQUE REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (commitment_id, due_date)
);

CREATE INDEX IF NOT EXISTS idx_commitment_occurrences_workspace_due
  ON public.commitment_occurrences(workspace_id, due_date, status);

ALTER TABLE public.commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commitment_occurrences ENABLE ROW LEVEL SECURITY;

CREATE POLICY commitments_select ON public.commitments
  FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY commitments_insert ON public.commitments
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY commitments_update ON public.commitments
  FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY commitments_delete ON public.commitments
  FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY commitment_occurrences_select ON public.commitment_occurrences
  FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY commitment_occurrences_insert ON public.commitment_occurrences
  FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY commitment_occurrences_update ON public.commitment_occurrences
  FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY commitment_occurrences_delete ON public.commitment_occurrences
  FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE OR REPLACE FUNCTION public.pay_commitment_occurrence(
  p_occurrence_id UUID,
  p_paid_date DATE DEFAULT CURRENT_DATE,
  p_account_id UUID DEFAULT NULL,
  p_existing_transaction_id UUID DEFAULT NULL
)
RETURNS public.commitment_occurrences
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_occ public.commitment_occurrences;
  v_comm public.commitments;
  v_tx public.transactions;
  v_tx_id UUID;
BEGIN
  SELECT * INTO v_occ
  FROM public.commitment_occurrences
  WHERE id = p_occurrence_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ocorrência de compromisso não encontrada ou sem permissão.';
  END IF;

  IF v_occ.status <> 'pending' OR v_occ.transaction_id IS NOT NULL THEN
    RAISE EXCEPTION 'Este vencimento já foi pago ou cancelado.';
  END IF;

  SELECT * INTO v_comm
  FROM public.commitments
  WHERE id = v_occ.commitment_id;

  IF p_existing_transaction_id IS NOT NULL THEN
    SELECT * INTO v_tx
    FROM public.transactions
    WHERE id = p_existing_transaction_id
      AND workspace_id = v_occ.workspace_id
      AND kind = 'expense';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Lançamento informado não encontrado ou incompatível.';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.commitment_occurrences
      WHERE transaction_id = p_existing_transaction_id
    ) THEN
      RAISE EXCEPTION 'Este lançamento já está vinculado a outro compromisso.';
    END IF;

    v_tx_id := v_tx.id;
  ELSE
    IF p_account_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.accounts
        WHERE id = p_account_id
          AND workspace_id = v_occ.workspace_id
          AND is_active = TRUE
      ) THEN
        RAISE EXCEPTION 'Conta selecionada inválida ou inativa.';
      END IF;
    END IF;

    INSERT INTO public.transactions (
      workspace_id,
      created_by,
      kind,
      description,
      amount_cents,
      competence_date,
      due_date,
      status,
      paid_at,
      account_id
    ) VALUES (
      v_occ.workspace_id,
      auth.uid(),
      'expense',
      v_comm.description,
      v_occ.amount_cents,
      COALESCE(p_paid_date, CURRENT_DATE),
      v_occ.due_date,
      'paid',
      COALESCE(p_paid_date, CURRENT_DATE),
      p_account_id
    )
    RETURNING id INTO v_tx_id;
  END IF;

  UPDATE public.commitment_occurrences
  SET status = 'paid',
      paid_at = COALESCE(p_paid_date, CURRENT_DATE),
      transaction_id = v_tx_id
  WHERE id = p_occurrence_id
  RETURNING * INTO v_occ;

  RETURN v_occ;
END;
$$;

REVOKE ALL ON FUNCTION public.pay_commitment_occurrence(UUID, DATE, UUID, UUID) FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commitments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.commitment_occurrences TO authenticated;
GRANT EXECUTE ON FUNCTION public.pay_commitment_occurrence(UUID, DATE, UUID, UUID) TO authenticated;
