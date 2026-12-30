-- Migration 0007: Melhorias em Metas (goal_type, status, kind em aportes e RPC atômica)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS goal_type TEXT NOT NULL DEFAULT 'custom',
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'completed', 'canceled'));

ALTER TABLE public.goal_contributions
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'deposit'
    CHECK (kind IN ('deposit', 'withdraw'));

CREATE OR REPLACE FUNCTION public.record_goal_movement(
  p_goal_id UUID,
  p_kind TEXT,
  p_amount_cents BIGINT,
  p_movement_date DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.goals
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_goal public.goals;
  v_new_cents BIGINT;
BEGIN
  IF p_kind NOT IN ('deposit', 'withdraw') THEN
    RAISE EXCEPTION 'Tipo de movimentação inválido.';
  END IF;

  IF p_amount_cents IS NULL OR p_amount_cents <= 0 THEN
    RAISE EXCEPTION 'O valor deve ser maior que zero.';
  END IF;

  SELECT * INTO v_goal
  FROM public.goals
  WHERE id = p_goal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Meta não encontrada ou sem permissão.';
  END IF;

  IF v_goal.status <> 'active' THEN
    RAISE EXCEPTION 'Apenas metas ativas podem receber movimentações.';
  END IF;

  IF p_kind = 'withdraw' AND p_amount_cents > v_goal.current_cents THEN
    RAISE EXCEPTION 'Não é possível retirar um valor maior do que o acumulado na meta.';
  END IF;

  v_new_cents := CASE
    WHEN p_kind = 'deposit' THEN v_goal.current_cents + p_amount_cents
    ELSE v_goal.current_cents - p_amount_cents
  END;

  UPDATE public.goals
  SET current_cents = v_new_cents
  WHERE id = p_goal_id
  RETURNING * INTO v_goal;

  INSERT INTO public.goal_contributions (
    workspace_id,
    goal_id,
    created_by,
    kind,
    amount_cents,
    contribution_date,
    notes
  ) VALUES (
    v_goal.workspace_id,
    v_goal.id,
    auth.uid(),
    p_kind,
    p_amount_cents,
    COALESCE(p_movement_date, CURRENT_DATE),
    NULLIF(TRIM(COALESCE(p_notes, '')), '')
  );

  RETURN v_goal;
END;
$$;

REVOKE ALL ON FUNCTION public.record_goal_movement(UUID, TEXT, BIGINT, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_goal_movement(UUID, TEXT, BIGINT, DATE, TEXT) TO authenticated;
