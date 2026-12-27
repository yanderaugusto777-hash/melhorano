-- 0003_rls_and_license_enforcement.sql
-- Políticas RLS para isolamento estrito entre usuários/espaços e bloqueio de escrita no backend quando a licença expirar.

-- Funções auxiliares SECURITY DEFINER (evitam recursão em RLS e centralizam regras de acesso)
CREATE OR REPLACE FUNCTION public.is_workspace_member(p_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(p_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.workspace_members wm
    WHERE wm.workspace_id = p_workspace_id
      AND wm.user_id = auth.uid()
      AND wm.role = 'owner'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_active_license(p_workspace_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_licenses wl
    WHERE wl.workspace_id = p_workspace_id
      AND wl.status = 'active'
      AND wl.valid_from <= NOW()
      AND wl.valid_until > NOW()
  );
$$;

REVOKE ALL ON FUNCTION public.is_workspace_member(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_owner(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_active_license(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_license(UUID) TO authenticated;

-- Aceitação atômica de convite para modo casal (uso único, expiração e validação de e-mail)
CREATE OR REPLACE FUNCTION public.accept_workspace_invite(p_token_hash TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_user_email TEXT := LOWER(COALESCE(auth.jwt()->>'email', ''));
  v_invite public.workspace_invites%ROWTYPE;
BEGIN
  IF v_user_id IS NULL OR v_user_email = '' THEN
    RAISE EXCEPTION 'Usuário não autenticado.';
  END IF;

  UPDATE public.workspace_invites
  SET status = 'accepted',
      used_at = NOW()
  WHERE token_hash = p_token_hash
    AND status = 'pending'
    AND expires_at > NOW()
    AND LOWER(email) = v_user_email
  RETURNING * INTO v_invite;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Convite inválido, expirado, já utilizado ou destinado a outro e-mail.';
  END IF;

  IF NOT public.has_active_license(v_invite.workspace_id) THEN
    RAISE EXCEPTION 'O espaço financeiro não possui licença ativa.';
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (v_invite.workspace_id, v_user_id, 'member')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.workspaces
  SET type = 'shared'
  WHERE id = v_invite.workspace_id
    AND type = 'individual';

  RETURN v_invite.workspace_id;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_workspace_invite(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(TEXT) TO authenticated;

-- Habilitar RLS em todas as tabelas
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;

-- PROFILES: usuário só vê e edita o próprio perfil
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- WORKSPACES: membros leem; apenas owner atualiza
CREATE POLICY workspaces_select_member ON public.workspaces
  FOR SELECT USING (public.is_workspace_member(id));

CREATE POLICY workspaces_update_owner ON public.workspaces
  FOR UPDATE USING (public.is_workspace_owner(id)) WITH CHECK (public.is_workspace_owner(id));

-- WORKSPACE_MEMBERS: membros veem integrantes; apenas owner gerencia
CREATE POLICY workspace_members_select_member ON public.workspace_members
  FOR SELECT USING (public.is_workspace_member(workspace_id));

CREATE POLICY workspace_members_insert_owner ON public.workspace_members
  FOR INSERT WITH CHECK (public.is_workspace_owner(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY workspace_members_delete_owner_or_self ON public.workspace_members
  FOR DELETE USING (public.is_workspace_owner(workspace_id) OR user_id = auth.uid());

-- WORKSPACE_INVITES: apenas owner gerencia convites quando licença ativa
CREATE POLICY workspace_invites_select_owner ON public.workspace_invites
  FOR SELECT USING (public.is_workspace_owner(workspace_id));

CREATE POLICY workspace_invites_insert_owner ON public.workspace_invites
  FOR INSERT WITH CHECK (public.is_workspace_owner(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY workspace_invites_update_owner ON public.workspace_invites
  FOR UPDATE USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));

-- WORKSPACE_LICENSES: membros podem consultar status da licença; escrita apenas via service_role/Edge Function
CREATE POLICY workspace_licenses_select_member ON public.workspace_licenses
  FOR SELECT USING (public.is_workspace_member(workspace_id));

-- AUDIT_LOGS: membros podem consultar; escrita apenas via triggers/servidor
CREATE POLICY audit_logs_select_member ON public.audit_logs
  FOR SELECT USING (public.is_workspace_member(workspace_id));

-- TABELAS FINANCEIRAS:
-- SELECT: permitido para membros do espaço (preserva histórico em modo somente leitura após expiração)
-- INSERT/UPDATE/DELETE: permitido apenas para membros E com licença ativa (has_active_license)

CREATE POLICY accounts_select ON public.accounts FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY accounts_insert ON public.accounts FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY accounts_update ON public.accounts FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY accounts_delete ON public.accounts FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY categories_select ON public.categories FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY categories_insert ON public.categories FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY categories_update ON public.categories FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY categories_delete ON public.categories FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY credit_cards_select ON public.credit_cards FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY credit_cards_insert ON public.credit_cards FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY credit_cards_update ON public.credit_cards FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY credit_cards_delete ON public.credit_cards FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY transactions_select ON public.transactions FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY transactions_insert ON public.transactions FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY transactions_update ON public.transactions FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY transactions_delete ON public.transactions FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY transfers_select ON public.transfers FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY transfers_insert ON public.transfers FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY transfers_delete ON public.transfers FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY installment_plans_select ON public.installment_plans FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY installment_plans_insert ON public.installment_plans FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY installment_plans_delete ON public.installment_plans FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY installments_select ON public.installments FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY installments_insert ON public.installments FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY installments_update ON public.installments FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY budgets_select ON public.budgets FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY budgets_insert ON public.budgets FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY budgets_update ON public.budgets FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY budgets_delete ON public.budgets FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY goals_select ON public.goals FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY goals_insert ON public.goals FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY goals_update ON public.goals FOR UPDATE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id)) WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY goals_delete ON public.goals FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

CREATE POLICY goal_contributions_select ON public.goal_contributions FOR SELECT USING (public.is_workspace_member(workspace_id));
CREATE POLICY goal_contributions_insert ON public.goal_contributions FOR INSERT WITH CHECK (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));
CREATE POLICY goal_contributions_delete ON public.goal_contributions FOR DELETE USING (public.is_workspace_member(workspace_id) AND public.has_active_license(workspace_id));

-- PAYMENT_EVENTS: sem acesso direto pelo cliente (apenas service_role)
