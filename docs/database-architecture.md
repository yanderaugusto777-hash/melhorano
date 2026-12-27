# Arquitetura de Banco de Dados, Autenticação e Segurança — Melhorano

## 1. Visão Geral e Princípios
- **Backend:** Supabase (PostgreSQL + Supabase Auth + RLS + Edge Functions).
- **Precisão Financeira:** Todos os valores monetários são armazenados em **centavos (`BIGINT`)**, eliminando erros de ponto flutuante.
- **Multi-ano:** Nenhuma tabela é separada por ano (ex: 2027, 2028). O ano é uma dimensão dos dados (`competence_date`, `year`, `month`).
- **Contexto Principal (`workspace_id`):** Todo dado financeiro pertence a um `workspace`, permitindo uso individual ou compartilhado (modo casal) com isolamento estrito via Row Level Security (RLS).

## 2. Modelo de Dados e Relacionamentos

### Núcleo de Acesso e Licenciamento (`0001_core_workspaces_auth.sql`)
- `auth.users` (Supabase Auth) → `profiles` (`1:1`, criado automaticamente via trigger `on_auth_user_created`).
- `workspaces` (`id`, `type`: `'individual' | 'shared'`, `owner_id` → `profiles.id`).
- `workspace_members` (`workspace_id`, `user_id`, `role`: `'owner' | 'member'`). Trigger `trg_prevent_owner_removal` impede que o proprietário deixe o espaço sem transferir a propriedade.
- `workspace_invites` (`token_hash`, `expires_at`, `used_at`, `status`): convites de uso único e com expiração para modo casal.
- `workspace_licenses` (`workspace_id`, `status`, `valid_from`, `valid_until`, `provider_transaction_id`): licença anual pertencente ao **espaço financeiro**. No modo casal, ambos os integrantes compartilham a mesma licença.
- `audit_logs`: trilha de auditoria para alterações financeiras críticas.

### Núcleo Financeiro (`0002_financial_schema.sql`)
- `accounts`: contas bancárias, carteiras e investimentos.
- `categories`: categorias de receita e despesa por espaço.
- `credit_cards`: cartões com limite, dia de fechamento e vencimento.
- `transactions`: receitas e despesas (`competence_date`, `due_date`, `paid_at`, `status`, `idempotency_key`).
- `transfers`: transferências entre contas (não contabilizadas como receita ou despesa).
- `installment_plans` & `installments`: compras parceladas e cronograma mensal de parcelas.
- `budgets`: planejamento mensal por categoria (`year`, `month`, `planned_cents`).
- `goals` & `goal_contributions`: metas financeiras e histórico de aportes.
- `payment_events`: registro idempotente de webhooks de pagamento (acesso exclusivo via `service_role`).

## 3. Fluxo de Autenticação
1. O usuário se cadastra ou faz login via **Supabase Auth** (e-mail/senha, magic link ou recuperação de senha).
2. Ao criar o usuário em `auth.users`, a função `handle_new_user()` cria automaticamente:
   - O registro em `public.profiles`;
   - Um espaço financeiro padrão (`individual`) em `public.workspaces`;
   - O vínculo como `owner` em `public.workspace_members`.
3. Todas as requisições do frontend usam o JWT do usuário autenticado (`anon` key + token de sessão). A chave `service_role` nunca é exposta no navegador.

## 4. Segurança, RLS e Bloqueio por Expiração de Licença (`0003_rls_and_license_enforcement.sql`)
- **Isolamento entre espaços:** Todas as tabelas têm RLS habilitado. O acesso é validado pelas funções `SECURITY DEFINER`:
  - `is_workspace_member(workspace_id)`
  - `is_workspace_owner(workspace_id)`
  - `has_active_license(workspace_id)`
- **Modo Somente Leitura após Expiração:**
  - Políticas `SELECT` exigem apenas `is_workspace_member(workspace_id)` — preservando 100% dos dados históricos para consulta.
  - Políticas `INSERT`, `UPDATE` e `DELETE` exigem `is_workspace_member(workspace_id) AND has_active_license(workspace_id)` — bloqueando qualquer alteração no backend caso a licença tenha expirado, mesmo que alguém tente chamar a API diretamente.
