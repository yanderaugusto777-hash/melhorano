-- Migration 0006: RPC para obter o horário atual do PostgreSQL (alinhado ao RLS)
create or replace function public.get_server_now()
returns timestamptz
language sql
stable
as $$
  select now();
$$;

revoke all on function public.get_server_now() from public;
grant execute on function public.get_server_now() to authenticated;
