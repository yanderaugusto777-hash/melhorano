# Estratégia de Backup e Recuperação — Melhorano

## 1. Política de Backup e Retenção
Para garantir a integridade dos dados financeiros dos usuários:
1. **Snapshots Diários Automatizados (Supabase/PostgreSQL):**
   - Retenção mínima recomendada: **7 a 30 dias** (conforme plano de produção).
2. **Point-in-Time Recovery (PITR):**
   - Obrigatório ao atingir ambiente de produção comercial, permitindo restauração até o segundo exato antes de uma falha lógica ou exclusão acidental.
3. **Exportação Lógica Periódica (`pg_dump`):**
   - Backup lógico semanal criptografado armazenado em bucket externo separado (ex: S3/R2 com versionamento e bloqueio de exclusão).

## 2. Procedimento de Restauração (Disaster Recovery)
1. **Incidente de Dados (ex: corrupção ou exclusão em massa):**
   - Colocar a aplicação em modo de manutenção.
   - Identificar o timestamp exato anterior ao incidente.
   - Executar restauração via **PITR** no painel Supabase para um projeto/instância de staging primeiro.
   - Validar integridade referencial (`workspaces`, `transactions`, `workspace_licenses`).
   - Promover a instância restaurada ou aplicar recuperação seletiva.
2. **Teste Periódico de Restauração:**
   - Realizar simulação trimestral de restauração em ambiente de staging para validar RPO (Recovery Point Objective) e RTO (Recovery Time Objective).
