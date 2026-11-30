# Schema versionado do Supabase

`000001_base.sql` é um dump congelado do schema de produção, montado por
concatenação dos oito `scripts/*.sql` na ordem usada por `verificar-sql.mjs`:

1. `rls.sql`
2. `live_rls.sql`
3. `live_points.sql`
4. `app_version_sha.sql`
5. `app_version.sql`
6. `crashes.sql`
7. `track_shares.sql`
8. `account_delete.sql`

O formato é `NNNNNN_nome.sql`, com seis dígitos e sequência contínua a partir
de `000001`. A cada mudança nos SQL de produção, acrescente `000002_*.sql` com
o `ALTER`/`CREATE` necessário, ou regenere o dump base se a mudança for uma
correção do próprio histórico. Nunca reescreva uma migração já numerada: a
nuvem pode tê-la aplicado.

Este dump **não é aplicado pelo `publicar-sql.sh`**. Os ficheiros executáveis
de deploy continuam sendo os oito `scripts/*.sql`, pela ordem do
`verificar-sql.mjs` e do workflow `verificar-nuvem.yml`. O dump é uma
fotografia verificável: `scripts/verificar-schema.mjs` aplica as migrações em
ordem no PGlite e compara o catálogo resultante com o catálogo obtido ao
aplicar os SQL de produção na mesma ordem. Se alguém mudar um SQL e esquecer
o dump, a comparação falha.

O verificador corre no `pretest` (via `verificar-sql.mjs`) e no passo
"Confere o schema versionado" do `verificar-nuvem.yml`, que passa a lista de
migrações em ordem. `__tests__/sqlWiring.test.ts` fixa a paridade dos três
sítios.

`app_version.sql` é gerado e muda a cada release. O dump guarda o valor que
tinha quando foi congelado; a comparação do verificador é de estrutura
(tabelas, colunas, funções e políticas), não de dados, e o ponteiro verdadeiro
continua a ser escrito pelo workflow da build.
