-- 0009_dashboard_balance_rpc.sql
-- RPC somente leitura para cálculo consolidado do Saldo Geral do Dashboard no PostgreSQL,
-- eliminando a transferência de todo o histórico de transações pagas e transferências para o cliente.

CREATE OR REPLACE FUNCTION public.get_workspace_balance_breakdown(p_workspace_id UUID)
RETURNS TABLE (
  liquid_accounts_cents BIGINT,
  investment_accounts_cents BIGINT,
  unlinked_paid_net_cents BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_workspace_member(p_workspace_id) THEN
    RAISE EXCEPTION 'Acesso negado ao espaço financeiro.';
  END IF;

  RETURN QUERY
  WITH active_accounts AS (
    SELECT
      a.id,
      a.type,
      a.initial_balance_cents
    FROM public.accounts a
    WHERE a.workspace_id = p_workspace_id
      AND a.is_active = TRUE
  ),
  account_tx_deltas AS (
    SELECT
      t.account_id,
      COALESCE(
        SUM(
          CASE
            WHEN t.kind = 'income' THEN t.amount_cents
            ELSE -t.amount_cents
          END
        ),
        0
      )::BIGINT AS delta_cents
    FROM public.transactions t
    INNER JOIN active_accounts aa ON aa.id = t.account_id
    WHERE t.workspace_id = p_workspace_id
      AND t.status = 'paid'
    GROUP BY t.account_id
  ),
  transfer_deltas AS (
    SELECT
      acc_id,
      COALESCE(SUM(delta), 0)::BIGINT AS delta_cents
    FROM (
      SELECT
        tr.from_account_id AS acc_id,
        -tr.amount_cents AS delta
      FROM public.transfers tr
      INNER JOIN active_accounts aa ON aa.id = tr.from_account_id
      WHERE tr.workspace_id = p_workspace_id
      UNION ALL
      SELECT
        tr.to_account_id AS acc_id,
        tr.amount_cents AS delta
      FROM public.transfers tr
      INNER JOIN active_accounts aa ON aa.id = tr.to_account_id
      WHERE tr.workspace_id = p_workspace_id
    ) sub
    GROUP BY acc_id
  ),
  account_balances AS (
    SELECT
      aa.type,
      (
        aa.initial_balance_cents
        + COALESCE(txd.delta_cents, 0)
        + COALESCE(trd.delta_cents, 0)
      )::BIGINT AS current_cents
    FROM active_accounts aa
    LEFT JOIN account_tx_deltas txd ON txd.account_id = aa.id
    LEFT JOIN transfer_deltas trd ON trd.acc_id = aa.id
  ),
  unlinked_paid AS (
    SELECT
      COALESCE(
        SUM(
          CASE
            WHEN t.kind = 'income' THEN t.amount_cents
            ELSE -t.amount_cents
          END
        ),
        0
      )::BIGINT AS net_cents
    FROM public.transactions t
    WHERE t.workspace_id = p_workspace_id
      AND t.status = 'paid'
      AND t.account_id IS NULL
      AND t.credit_card_id IS NULL
  )
  SELECT
    COALESCE(SUM(CASE WHEN ab.type <> 'investment' THEN ab.current_cents ELSE 0 END), 0)::BIGINT AS liquid_accounts_cents,
    COALESCE(SUM(CASE WHEN ab.type = 'investment' THEN ab.current_cents ELSE 0 END), 0)::BIGINT AS investment_accounts_cents,
    (SELECT up.net_cents FROM unlinked_paid up)::BIGINT AS unlinked_paid_net_cents
  FROM account_balances ab;
END;
$$;

REVOKE ALL ON FUNCTION public.get_workspace_balance_breakdown(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_workspace_balance_breakdown(UUID) TO authenticated;
