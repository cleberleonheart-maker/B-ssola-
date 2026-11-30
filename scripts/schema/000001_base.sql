-- RLS para as tabelas sincronizadas pelo app.
-- Rodar no Supabase > SQL Editor > New query e executar.
-- O app usa auth anonimo (signInAnonymously): auth.uid() eh o id da sessao,
-- gravado na coluna user_id como texto. service_role (script publicar-supabase.sh)
-- continua passando por RLS (admin bypass).

-- =====...=============================================================
-- Memoria persistente da assistente
-- =====...=============================================================
-- O app faz upsert com onConflict('user_id') em {user_id, facts, history, updated_at}.
create table if not exists public.virgin_memory (
  user_id text not null,
  facts jsonb,
  history jsonb,
  updated_at timestamptz not null default now(),
  constraint virgin_memory_pkey primary key (user_id)
);

alter table virgin_memory enable row level security;

drop policy if exists "own_select_virgin_memory" on virgin_memory;
create policy "own_select_virgin_memory"
on virgin_memory for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_virgin_memory" on virgin_memory;
create policy "own_insert_virgin_memory"
on virgin_memory for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_virgin_memory" on virgin_memory;
create policy "own_update_virgin_memory"
on virgin_memory for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_virgin_memory" on virgin_memory;
create policy "own_delete_virgin_memory"
on virgin_memory for delete
using (user_id::text = auth.uid()::text);

-- =====...=============================================================
-- tracks: trilhas gravadas
-- =====...=============================================================
-- O app faz upsert com onConflict('id') em {user_id, id, data, updated_at}.
-- A tabela pode nao existir ainda: texto abaixo a cria se preciso.
create table if not exists public.tracks (
  user_id text not null,
  id text not null,
  data jsonb,
  updated_at timestamptz not null default now(),
  constraint tracks_pkey primary key (id)
);
create index if not exists tracks_user_id_idx on public.tracks (user_id);

alter table tracks enable row level security;

drop policy if exists "own_select_tracks" on tracks;
create policy "own_select_tracks"
on tracks for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_tracks" on tracks;
create policy "own_insert_tracks"
on tracks for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_tracks" on tracks;
create policy "own_update_tracks"
on tracks for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_tracks" on tracks;
create policy "own_delete_tracks"
on tracks for delete
using (user_id::text = auth.uid()::text);

-- =====...=============================================================
-- notes: notas de campo
-- =====...=============================================================
-- O app faz upsert com onConflict('id') em {user_id, id, data, updated_at}.
-- A tabela pode nao existir ainda: texto abaixo a cria se preciso.
create table if not exists public.notes (
  user_id text not null,
  id text not null,
  data jsonb,
  updated_at timestamptz not null default now(),
  constraint notes_pkey primary key (id)
);
create index if not exists notes_user_id_idx on public.notes (user_id);

alter table notes enable row level security;

drop policy if exists "own_select_notes" on notes;
create policy "own_select_notes"
on notes for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_notes" on notes;
create policy "own_insert_notes"
on notes for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_notes" on notes;
create policy "own_update_notes"
on notes for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_notes" on notes;
create policy "own_delete_notes"
on notes for delete
using (user_id::text = auth.uid()::text);

-- =====...=============================================================
-- waypoints: pontos guardados
-- =====...=============================================================
-- O app faz upsert com onConflict('id') em {user_id, id, data, updated_at}.
-- Mesma forma de `tracks`/`notes`: o waypoint inteiro viaja em `data` e a
-- tabela guarda so a chave. E a tabela que faltava para o #18 — sem ela trocar
-- de telemovel perdia os pontos, que so viviam no AsyncStorage.
create table if not exists public.waypoints (
  user_id text not null,
  id text not null,
  data jsonb,
  updated_at timestamptz not null default now(),
  constraint waypoints_pkey primary key (id)
);
create index if not exists waypoints_user_id_idx on public.waypoints (user_id);

alter table waypoints enable row level security;

drop policy if exists "own_select_waypoints" on waypoints;
create policy "own_select_waypoints"
on waypoints for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_waypoints" on waypoints;
create policy "own_insert_waypoints"
on waypoints for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_waypoints" on waypoints;
create policy "own_update_waypoints"
on waypoints for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_waypoints" on waypoints;
create policy "own_delete_waypoints"
on waypoints for delete
using (user_id::text = auth.uid()::text);

-- =====...=============================================================
-- app_version: leitura publica (o app consulta sem login);
-- gravacao fica so com service_role (bypassa RLS).
-- =====...=============================================================
-- Pode nao existir ainda (o workflow usa PATCH com service_role).
-- `version_name` e `update_url` NOT NULL: e' assim que a nuvem esta, e este
-- ficheiro descreve o schema que ja existe. Ver a nota em app_version.sql --
-- o `insert` de seeding abaixo falhava com 23502 quando o CI passou a aplicar
-- os ficheiros sozinho, porque o NOT NULL e' conferido antes do `on conflict`.
create table if not exists public.app_version (
  id integer not null,
  version_code integer not null,
  version_name text not null,
  update_url text not null,
  message text,
  required boolean not null default false,
  constraint app_version_pkey primary key (id)
);
insert into public.app_version (id, version_code, version_name, update_url)
values (1, 0, 'v0', '')
on conflict (id) do nothing;

alter table app_version enable row level security;

drop policy if exists "public_read_app_version" on app_version;
create policy "public_read_app_version"
on app_version for select
to anon, authenticated
using (true);

-- ============================================================
-- Rastreio ao vivo por link (ideia #24)
-- ============================================================
-- Fluxo:
--  1. O app cria a sessao (token unico + expires_at) e, a cada
--     intervalo (~5 s), faz upsert da posicao (RLS: so o dono).
--  2. O dono envia por WhatsApp/SMS o link da pagina de visualizacao
--     (web/live.html no Storage publico) com o token no hash.
--  3. A pagina chama get_live_position(token) com a anon key. A funcao
--     e SECURITY DEFINER e SEMPRE valida: token existe + nao expirou +
--     retorna apenas lat/lng/heading/accuracy/... Nunca expoe user_id.
--  4. Ao expirar, a funcao devolve vazio -> pagina consulta get_live_status
--     (que nao devolve coordenada) para dizer "expirou" em vez de "encerrado".
-- Idempotente. Rode no Supabase > SQL Editor > New query.
-- ============================================================

-- ============================================================
create table if not exists public.live_shares (
  token text not null,
  user_id text not null,
  latitude double precision not null default 0,
  longitude double precision not null default 0,
  accuracy double precision,
  heading double precision,
  speed double precision,
  altitude double precision,
  battery_level integer,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  constraint live_shares_pkey primary key (token)
);

create index if not exists live_shares_user_id_idx on public.live_shares (user_id);
create index if not exists live_shares_expires_idx on public.live_shares (expires_at);

-- stopped_at (ideia #100): quando a pessoa carrega em "Parar", a linha deixa
-- de ser apagada e passa a ser marcada. Guardar a linha e' o que permite ao
-- historico de partilhas responder "mandei um link as 21h04 e durou 30 min" --
-- com a linha apagada nao havia comodo de saber sequer que a sessao existiu.
-- Enquanto `stopped_at` estiver preenchido, as RPCs de posicao e de trajecto
-- escondem a sessao como se estivesse apagada: parar e' parar de partilhar.
-- O `if not exists` e' porque a tabela ja existe na nuvem; sem ele, republicar
-- este ficheiro rebentaria em cada release.
alter table public.live_shares add column if not exists stopped_at timestamptz;

-- battery_level (ideia #103): o percentual de bateria do telemovel, gravado pelo
-- servico nativo a cada push e devolvido ao viewer pelo get_live_position. E o
-- que permite a quem recebe o link decidir telefonar em vez de esperar: com a
-- bateria a morrer o aparelho da o mesmo que um desligado — SEM SINAL para sempre.
-- O `if not exists` e' pela mesma razao do `stopped_at`: a tabela ja existe na
-- nuvem, e sem ele republicar este ficheiro rebentaria em cada release.
alter table public.live_shares add column if not exists battery_level integer;

alter table live_shares enable row level security;

-- ============================================================
-- RLS: dono le / cria / atualiza / encerra a propria sessao.
-- ============================================================
drop policy if exists "own_select_live_shares" on live_shares;
create policy "own_select_live_shares"
on live_shares for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_live_shares" on live_shares;
create policy "own_insert_live_shares"
on live_shares for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_live_shares" on live_shares;
create policy "own_update_live_shares"
on live_shares for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_live_shares" on live_shares;
create policy "own_delete_live_shares"
on live_shares for delete
using (user_id::text = auth.uid()::text);

-- ============================================================
-- Funcao publica de leitura: valida token + expiracao, devolve
-- apenas a posicao. O viewer (web) chama com o token do link.
-- SECURITY DEFINER: quem chama NAO precisa enxergar a tabela.
--
-- O `drop` antes do `create` e' obrigatorio: o Postgres nao deixa mudar o tipo
-- de retorno de uma funcao que ja existe, e acrescentar a coluna
-- `battery_level` ao `returns table` e mudar o tipo — a mesma razao pela qual a
-- `get_live_status` ja o faz.
-- ============================================================
drop function if exists public.get_live_position(text);

create or replace function public.get_live_position(p_token text)
returns table (
  latitude double precision,
  longitude double precision,
  accuracy double precision,
  heading double precision,
  speed double precision,
  altitude double precision,
  battery_level integer,
  started_at timestamptz,
  expires_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
    select s.latitude, s.longitude, s.accuracy, s.heading, s.speed,
           s.altitude, s.battery_level, s.started_at, s.expires_at, s.updated_at
    from public.live_shares s
    where s.token = p_token
      and s.expires_at > now()
      and s.stopped_at is null
    limit 1;
end;
$$;

-- A justica do link eh o token: se expirou ou token errado, devolve vazio.
-- Concede EXECUTE a anon (pagina web usa anon key + RLS da funcao).
grant execute on function public.get_live_position(text) to anon, authenticated;

-- ============================================================
-- Só o estado da sessao, sem coordenada.
--
-- A posicao some da resposta por dois motivos que o viewer precisa
-- distinguir: a pessoa encerrou (a sessao foi marcada com `stopped_at`, ou a
-- linha antiga apagada) ou o prazo venceu (a linha continua la, e a RPC
-- acima esconde por `expires_at > now()`). Sem esta funcao o viewer dizia
-- "🛑 encerrado pela pessoa" para um prazo so cumprido -- o sumico ficava sem
-- explicacao nenhuma.
--
-- `stopped_at` veio com o historico de partilhas (#100): parar deixou de
-- apagar a linha e passou a marca-la, e sem esta coluna na resposta o viewer
-- passava a dizer "expirou" para uma sessao que a propria pessoa parou.
-- O `drop` antes do `create` e' obrigatorio: o Postgres nao deixa mudar o
-- tipo de retorno de uma funcao que ja existe, e acrescentar uma coluna a
-- `returns table` e mudar o tipo.
--
-- Devolve carimbos de tempo e nada mais: quem tem o link expirado continua
-- sem acesso a posicao. A linha expirada fica na tabela de proposito (e o
-- indice de `expires_at` e o que faz as RPCs acima filtrarem barato), porque e
-- ela que permite essa resposta.
-- ============================================================
drop function if exists public.get_live_status(text);

create function public.get_live_status(p_token text)
returns table (
  expires_at timestamptz,
  updated_at timestamptz,
  expired boolean,
  stopped boolean
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select s.expires_at, s.updated_at, s.expires_at <= now(),
         s.stopped_at is not null
  from public.live_shares s
  where s.token = p_token
  limit 1;
$$;

grant execute on function public.get_live_status(text) to anon, authenticated;

-- ============================================================
-- OPCIONAL — bucket publico "live" para hospedar web/live.html.
-- Se nao quiser Storage, pode hospedar em qualquer CDN/CSP.
-- ============================================================
-- Rode UMA vez (nao e idempotente por design, evita criar+apagar a toa):
--   select 1 from storage.buckets where id = 'live'
--   and depois, se vazio:
--   insert into storage.buckets (id, name, public)
--   values ('live', 'live', true);
-- Depois envie web/live.html como "Storage > live > Upload" e o link fica:
--   https://<PROJETO>.supabase.co/storage/v1/object/public/live/live.html#<TOKEN>


-- ============================================================
-- Trajecto completo do rastreio ao vivo (ideia #92)
-- ============================================================
-- Problema: `live_shares` e um `upsert` por token — uma linha, um ponto.
-- A pagina (web/live.html) montava o trajecto com o que ia lendo a cada
-- 5 s, portanto quem abrisse o link 20 minutos depois do inicio via so a
-- straight line do ponto actual, sem o caminho percorrido.
--
-- Solucao: uma segunda tabela, `live_points`, onde cada fix e uma linha nova
-- em vez de uma sobrescrita. `live_shares` continua a ser a "posicao agora"
-- (e a fonte da verdade sobre se a sessao esta viva), `live_points` e a memoria
-- do percurso.
--
-- Fluxo:
--  1. O app grava o fix nas duas tabelas: upsert em `live_shares` (como
--     antes) e insert em `live_points`.
--  2. A pagina continua a ler `get_live_position` para a posicao actual e
--     passa a ler `get_live_track(token, after)` para o trajecto.
--  3. `get_live_track` devolve os pontos com `id > after`, por ordem de id.
--     O viewer guarda o ultimo id e cada poll traz so o que apareceu entretanto:
--     um poll de 5 s sobre 2 h de sessao custa duas linhas, nao 1440.
--  4. Ao encerrar, o app apaga os pontos da sessao, como ja apaga a linha.
--
-- Porque `id` e nao `recorded_at`: o `id` e denso e monotono, portanto
-- "depois do ponto N" nao tem buracos nem empates. `recorded_at` pode vir
-- repetido (o service e o JS podem gravar no mesmo segundo) e faria o viewer
-- saltar pontos ou repetir o ultimo.
--
-- Idempotente. Rode no Supabase > SQL Editor > New query.
-- ============================================================

create table if not exists public.live_points (
  id bigint generated always as identity primary key,
  token text not null,
  user_id text not null,
  latitude double precision not null,
  longitude double precision not null,
  accuracy double precision,
  heading double precision,
  speed double precision,
  altitude double precision,
  battery_level integer,
  recorded_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- battery_level (ideia #103): o mesmo percentual que vai em `live_shares`,
-- gravado por linha para o historico nao perder o contexto de cada fix. O
-- viewer nao le (a posicao actual e a `get_live_position`), mas a coluna
-- existe dos dois lados para o mesmo payload nao dar 400 num ou noutro.
-- O `if not exists` e' porque a tabela ja existe na nuvem.
alter table public.live_points add column if not exists battery_level integer;

-- O viewer le por token e em ordem de id; o dono apaga por token+user_id.
create index if not exists live_points_token_id_idx
  on public.live_points (token, id);

-- `expires_at` nao e um filtro da RPC (ela valida contra `live_shares`, que e
-- quem sabe se a sessao continua viva) mas e o que permite a limpeza: sem este
-- indice, um `delete` de expurgo faz seq scan de tudo.
create index if not exists live_points_expires_idx
  on public.live_points (expires_at);

alter table live_points enable row level security;

-- ============================================================
-- RLS: so o dono escreve, so o dono le, so o dono apaga.
--
-- O anon key nao chega a ver nada disto: quem ve o trajecto e a pagina, que
-- nao tem sessao, e por isso passa pela RPC SECURITY DEFINER abaixo. A RLS
-- aqui existe para o caso inverso — o app, com o JWT da sessao anonima, so
-- mexer nas proprias linhas.
-- ============================================================
drop policy if exists "own_select_live_points" on live_points;
create policy "own_select_live_points"
on live_points for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_live_points" on live_points;
create policy "own_insert_live_points"
on live_points for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_live_points" on live_points;
create policy "own_delete_live_points"
on live_points for delete
using (user_id::text = auth.uid()::text);

-- ============================================================
-- Leitura publica do trajecto, com a justica do token.
--
-- Devolve `id` para o viewer poder pedir "o que ha depois deste" no poll
-- seguinte, e nada mais: `user_id` nao sai daqui, tal como em `get_live_position`.
--
-- O `join` com `live_shares` e o que mantem a paridade com a posicao actual: se
-- a sessao foi apagada (a pessoa encerra) ou expirou, esta funcao devolve vazio
-- tal como `get_live_position` devolve. Sem o join, um link encerrado
-- continuaria a desenhar o percurso para quem ja tinha o historico em cache
-- ate o proximo poll — e o `get_live_status` responderia "encerrado" enquanto o
-- mapa ainda mostrava o caminho.
-- ============================================================
create or replace function public.get_live_track(p_token text, p_after bigint default 0)
returns table (
  id bigint,
  latitude double precision,
  longitude double precision,
  accuracy double precision,
  heading double precision,
  speed double precision,
  altitude double precision,
  recorded_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
    select p.id, p.latitude, p.longitude, p.accuracy, p.heading, p.speed,
           p.altitude, p.recorded_at
    from public.live_points p
    join public.live_shares s on s.token = p.token
    where p.token = p_token
      and p.id > greatest(coalesce(p_after, 0), 0)
      and s.expires_at > now()
      and s.stopped_at is null
    order by p.id
    limit 2000;
end;
$$;

grant execute on function public.get_live_track(text, bigint) to anon, authenticated;

-- ============================================================
-- Purga das sessoes que acabaram sem ninguem as apagar.
--
-- O `live_shares` guarda a linha expirada de proposito (e o `get_live_status`
-- precisa dela para responder "expirou" em vez de "encerrado"), mas os pontos
-- nao servem para nada depois do prazo. Quem os apaga e o dono, na app:
-- `deleteExpiredLivePoints` em `cloud.ts`, uma vez por processo no primeiro
-- `pushLiveFix`. Uma sessao que morre sem `stopLiveShare` — app fechada a
-- forca, crash, um delete que ficou sem rede — e precisamente a linha que
-- ficava: nao tem token com que ir busca-la, e e por isso que o filtro e o
-- `expires_at` e nao o token. Uma sessao a decorrer tem `expires_at` no
-- futuro, o que a torna intocavel.
--
--   select cron.schedule(
--     'purge-live-points',
--     '*/15 * * * *',
--     $$delete from public.live_points where expires_at < now()$$
--   );
--
-- O `cron.schedule` la em cima continua opcional, como sempre foi: `pg_cron`
-- nao vem ligada em todos os projectos, e a app ja faz o trabalho.
--
-- O que a app nao apaga sao as linhas de uma sessao cujo dono ja nao tem
-- sessao nenhuma (conta apagada, ou quem nunca mais abriu a app): isso e' o
-- `scripts/limpar-orfaos.mjs` (ideia #98), de madrugada, com a `service_role`.
-- ============================================================

-- ============================================================
-- Verificacao depois de rodar:
--   select count(*) from public.live_points;                 -- 0 no inicio
--   select proname from pg_proc where proname = 'get_live_track';
-- ============================================================

-- =====================================================================
-- app_version.apk_sha256: o hash do APK que o CI acabou de publicar.
-- Corre no SQL Editor do Supabase. Roda mais do que uma vez sem estragar.
--
-- Para que serve, e porque uma coluna parece pouca coisa:
-- o app já sabia que o link era https, o que resolve um servidor falso. O que
-- ficava por resolver era o binario trocado no caminho. Agora o app compara o
-- ficheiro que desceu com DUAS fontes, feitas por quem nao e o app: o `digest`
-- que a GitHub calcula por asset, e este campo, que o CI escreve no mesmo
-- instante em que publica. Alguem que consiga trocar um so dos lados esbarra
-- na comparacao; teria de trocar os dois.
--
-- Sem esta coluna o build continua a publicar (o CI tenta o PATCH, e se falhar
-- repete sem o campo), mas o app fica so com uma fonte de hash.
-- =====================================================================
alter table public.app_version
  add column if not exists apk_sha256 text;

comment on column public.app_version.apk_sha256 is
  'SHA-256 do APK publicado, gravado pelo CI. Segunda fonte, a par do digest da GitHub.';

-- Verificar depois de correr:
--   select version_code, apk_sha256 from public.app_version;
-- Deve vir preenchido a partir da proxima release. Os valores antigos ficam
-- null, e o app trata null como "ninguem sabe", nao como "bater certo".


-- =====================================================================
-- app_version: a linha que o app consulta para saber que ha versao nova.
--
-- Gerado por scripts/publicar-supabase.sh. Copie e cole no SQL Editor quando
-- nao ha chave de escrita; com chave, o script grava isto direto.
--
-- Duas guardas, e sao as duas que impedem que este ficheiro dane a linha da
-- nuvem. O workflow "Schema do Supabase" aplica os scripts/*.sql em qualquer
-- commit que os toque, e este ficheiro fica desatualizado entre releases:
--
--   1. 'where version_code <= 211' — impede que a versao antiga
--      volte a ser reposta. Sem ela, a linha ficava a dizer 197 com o hash do
--      APK 210.
--
--   2. o 'case' do hash — o hash so e' escrito quando a versao AVANCA. Com a
--      versao ja' em ca, o hash que esta la foi gravado pela release (que
--      conhece o asset publicado, e o asset de uma versao nao se substitui) e
--      este ficheiro, que e' uma fotografia, nao o troca. Era a segunda via do
--      mesmo bug: a linha dizia 211 com o hash de um APK 211 diferente, o app
--      dava "hash nao bate certo" e recusava-se a instalar.
--
-- Para corrigir um hash que ficou errado, use o caminho que conhece o asset
-- publicado: ./scripts/publicar-supabase.sh
-- =====================================================================
update app_version
set version_code = 211,
    version_name = '7.80',
    update_url = 'https://github.com/cleberleonheart-maker/B-ssola-/releases/download/bussola-apk/bussola-v211.apk',
    message = 'Nova versão disponível',
    required = false,
    apk_sha256 = case when version_code < 211 then '386cb3472fb31f3a5f2ed2f748f99d0e4e1a9f63d48691f3a05dca8cfeecd2f7' else apk_sha256 end
where id = 1 and version_code <= 211;


-- ============================================================
-- Relatório de crash (ideia #56)
-- ============================================================
-- Problema: um erro em produção é invisível. A pessoa vê a app fechar e não há
-- nada — nem stack, nem versão, nem quando. E o custo de um bug ser descoberto
-- por quem usa é o mais caro que há numa app de bússola e de SOS.
--
-- Solução: o crash vai para uma tabela, e o dono lê no Table Editor. Sem conta
-- nova, sem serviço de terceiros, sem DSN.
--
-- Porquê não o Sentry, que a ideia mencionava:
--   - o stack e o dispositivo de quem usa a app de emergência iam para fora, e
--     isso é uma decisão do dono, não uma conversa de implementação;
--   - uma conta nova, um DSN e um processador a facturar para substituir uma
--     tabela que já existe e que o CI já sabe aplicar e verificar.
--
-- Quem escreve: o `crashReporter.ts`, no `ErrorUtils.setGlobalHandler` e nos
-- boundaries do React. Ele grava em `AsyncStorage` e envia no arranque
-- seguinte — uma app que morreu não tem rede garantida para reportar antes de
-- morrer outra vez.
--
-- O que se guarda, e o que não:
--   guarda-se  mensagem, stack, versão do build, quando, e um `fingerprint`
--           (hash da mensagem) que é o que permite contar "isto happenceu 400
--           vezes" sem guardar 400 linhas;
--   não se guarda o device id, nem o nome, nem email, nem coordenadas, nem
--           nada que identifique quem instalou. Um relatório de crash não precisa
--           de saber quem é a pessoa para dizer o que é que o erro é — e uma
--           tabela de erros que também é uma lista de utilizadores é uma tabela
--           que um dia vaza.
--
-- `user_id` fica presente porque a RLS é por utilizador e é o que impede que
-- o crash de uma pessoa vá parar à linha de outra; e porque o `auth.uid()` da
-- sessão anónima identifica o aparelho sem dizer nada sobre a pessoa.
--
-- Idempotente. Rode no Supabase > SQL Editor > New query (ou deixe o CI
-- aplicar: este ficheiro entra na lista do `verificar-sql.mjs`).
-- ============================================================

create table if not exists public.crashes (
  id bigint generated always as identity primary key,
  -- O mesmo que o dono da sessão. A política compara com auth.uid().
  user_id text not null,
  -- `AppError.message` / o que o handler recebeu.
  message text not null,
  -- `AppError.stack`, sem o device id nem caminhos que não interessam.
  stack text,
  -- `7.33` e `164`: sem isto um erro de uma versão antiga é indistinguível do
  -- mesmo erro na actual, e a decisão de "já corrigi?" fica impossivel.
  app_version text,
  version_code integer,
  -- Hash da mensagem: é o que dá a contagem. Duas linhas com o mesmo
  -- fingerprint são o mesmo bug, e é isso que se quer ver.
  fingerprint text not null,
  -- Quando o crash aconteceu, e quando foi reportado (o arranque seguinte).
  happened_at timestamptz not null default now(),
  reported_at timestamptz not null default now(),
  -- Para a purga: um crash de hace seis meses já não interessa a ninguém.
  expires_at timestamptz not null
);

-- O log anónimo de sensores do relato de problema (ideia #63): os segundos que
-- antecedem o momento em que a pessoa relatou. Fica numa coluna própria e não
-- dentro do `stack`, porque não é um stack e quem lê a tabela não o deve
-- confundir com um. `alter` separado para que a tabela que já existe a ganhe
-- sem uma migração à mão — e `if not exists` para continuar a correr duas vezes.
alter table public.crashes
  add column if not exists sensor_log text;

-- A pergunta que se faz ao Table Editor é "quais são os bugs que ainda existem
-- na versão actual", e a resposta é filtrar por versão e ordenar por contagem.
create index if not exists crashes_fingerprint_idx
  on public.crashes (fingerprint, happened_at desc);

-- Um relatório que nunca é lido também é uma tabela que cresce sem parar.
create index if not exists crashes_expires_idx
  on public.crashes (expires_at);

alter table crashes enable row level security;

-- ============================================================
-- RLS: cada aparelho escreve e lê os seus crashes, e mais ninguém.
--
-- O `anon` não vê nada disto sem `auth.uid()`: um crash é do dono da sessão
-- anónima, e a tabela não é pública como a `app_version`. Só o crash reporter
-- escreve, e ele vai pelo cliente com o JWT da sessão, por isso a política de
-- insert tem de bater com o mesmo `user_id`.
-- ============================================================
drop policy if exists "own_select_crashes" on crashes;
create policy "own_select_crashes"
on crashes for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_crashes" on crashes;
create policy "own_insert_crashes"
on crashes for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_crashes" on crashes;
create policy "own_delete_crashes"
on crashes for delete
using (user_id::text = auth.uid()::text);

-- ============================================================
-- Limpeza dos relatórios antigos.
--
-- Corre na app, não aqui: `deleteExpiredCrashReports` em `cloud.ts`, chamada
-- pelo `flushCrashes` depois de um envio bem-sucedido. Só o dono apaga, e as
-- políticas de DELETE em cima garantem que é mesmo só o dono — o mesmo filtro
-- que a escrita. A alternativa era o `cron.schedule` abaixo, que precisa da
-- extension `pg_cron` e por isso ficou em comentário: uma limpeza que depende
-- de uma extension que nem todos os projectos têm é uma limpeza que não
-- acontece em silêncio. Aqui não há nada para ligar, e sem relatório novo não
-- há sequer pedido: a fila vazia não corre a limpeza.
--
-- O que a app não apaga são as linhas de quem já não tem sessão nenhuma —
-- conta apagada, ou quem nunca mais abriu a app depois do crash. Isso é o
-- `scripts/limpar-orfaos.mjs` (ideia #98), corre de madrugada com a
-- `service_role` e o mesmo filtro `expires_at < now()`.
--
--   select cron.schedule(
--     'purge-crashes',
--     '17 4 * * *',
--     $$delete from public.crashes where expires_at < now()$$
--   );
--
-- As 4:17 da manhã são de propósito: um `*/15` às 3h da manhã não tem a
-- ver com a ninguém e bate na mesma nas entradas de exemplo. Contadas em UTC,
-- que é o que o `cron.schedule` do Postgres usa por omissão — 4:17 UTC são
-- 1:17 de Brasília, que continua a ser a hora em que ninguém está a olhar.
-- ============================================================

-- ============================================================
-- Verificação depois de rodar:
--   select count(*) from public.crashes;   -- 0 no início
--   select proname from pg_proc where proname like 'crash%';  -- nada: é tabela
-- ============================================================


-- ============================================================
-- Partilha de trilha por link (ideia #37)
-- ============================================================
-- O app exporta o GPX para um ficheiro que a pessoa manda por WhatsApp ou
-- e-mail, mas o ficheiro vai com a trilha: quem o recebe tem de o ter
-- instalado para o abrir. Este esquema da a volta do problema: o app cria
-- uma linha de partilha com um token unico, e a pagina `web/gpx.html`
-- (publicada no GitHub Pages) le a trilha pela `get_track_share` e mostra o
-- mapa e o GPX para download.
--
-- Fluxo:
--  1. O app garante que a trilha esta na nuvem (upsert em `tracks`) e
--     insere a linha em `track_shares` com o token e a validade.
--  2. A pessoa manda o link, que tem o token no hash (nunca na query, para
--     nao vazar para o historico do navegador nem para o servidor).
--  3. A pagina chama `get_track_share(token)` com a anon key. A funcao e
--     SECURITY DEFINER e SEMPRE valida: token existe, nao expirou e a trilha
--     continua a ser do dono da partilha. Nunca devolve `user_id`.
--  4. Ao expirar, a funcao devolve NULL -> a pagina diz "link expirado" em
--     vez de "trilha vazia".
--
-- A RLS da tabela e a do dono, como nas outras: so quem criou a partilha a
-- ve, a apaga ou a renova. O anon nao tem SELECT na tabela -- passa pelo
-- caminho da funcao, que e o que valida o token.
--
-- Idempotente. Corre no Supabase > SQL Editor > New query, ou pelo
-- `scripts/publicar-sql.sh` (que e o que o CI faz).
-- ============================================================

create table if not exists public.track_shares (
  token text not null,
  user_id text not null,
  track_id text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint track_shares_pkey primary key (token)
);

create index if not exists track_shares_user_id_idx on public.track_shares (user_id);
create index if not exists track_shares_track_id_idx on public.track_shares (track_id);
create index if not exists track_shares_expires_idx on public.track_shares (expires_at);

alter table public.track_shares enable row level security;

-- ============================================================
-- RLS: o dono ve, cria, renova e apaga as suas partilhas.
-- ============================================================
drop policy if exists "own_select_track_shares" on public.track_shares;
create policy "own_select_track_shares"
on public.track_shares for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_track_shares" on public.track_shares;
create policy "own_insert_track_shares"
on public.track_shares for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_track_shares" on public.track_shares;
create policy "own_update_track_shares"
on public.track_shares for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_track_shares" on public.track_shares;
create policy "own_delete_track_shares"
on public.track_shares for delete
using (user_id::text = auth.uid()::text);

-- ============================================================
-- A leitura publica. Uma funcao, e nao uma politica com o token: a RLS
-- da tabela nao conhece o token, e abrir a tabela ao anon daria a
-- qualquer pessoa a lista de todos os tokens -- que sao as chaves das
-- partilhas.
--
-- O `drop` antes do `create` e' obrigatorio: o Postgres nao deixa mudar o
-- tipo de retorno de uma funcao que ja existe.
-- ============================================================
drop function if exists public.get_track_share(text);

create or replace function public.get_track_share(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  partilha public.track_shares;
  trilha public.tracks;
begin
  if p_token is null or p_token = '' then
    return null;
  end if;

  select * into partilha
    from public.track_shares
    where token = p_token
    limit 1;

  if not found then
    return null;
  end if;

  -- Expirada e' expirada: a linha fica na base (a pessoa pode ver que
  -- existiu), mas a trilha deixa de ser legivel.
  if partilha.expires_at <= now() then
    return null;
  end if;

  -- A trilha tem de ser a do dono da partilha. Sem esta clausula, um token
  -- apontaria para a trilha de outra pessoa.
  select * into trilha
    from public.tracks
    where id = partilha.track_id
      and user_id = partilha.user_id
    limit 1;

  if not found or trilha.data is null then
    return null;
  end if;

  return jsonb_build_object(
    'name', coalesce(trilha.data ->> 'name', 'Trilha'),
    'startedAt', trilha.data -> 'startedAt',
    'endedAt', trilha.data -> 'endedAt',
    'points', coalesce(trilha.data -> 'points', '[]'::jsonb),
    'distance', trilha.data -> 'distance',
    'eleGain', trilha.data -> 'eleGain',
    'eleLoss', trilha.data -> 'eleLoss',
    'expires_at', partilha.expires_at
  );
end;
$$;

grant execute on function public.get_track_share(text) to anon, authenticated;


-- ============================================================
-- Apagar a minha conta e os dados (ideia #101)
-- ============================================================
-- Nao havia sitio nenhum na app para largar dados. Cada aparelho novo e cada
-- execucao do verificar-crashes.mjs criam uma conta anonima que fica para
-- sempre; a unica forma de a tirar era o Table Editor.
--
-- delete_my_account() apaga as linhas do chamador em todas as tabelas do app
-- e a propria conta em auth.users. A RLS ja protege as linhas com auth.uid(),
-- mas nao chega: apagar o utilizador em auth.users nao e REST, e o Supabase
-- nao deixa o cliente remover-se a si proprio. Entra aqui uma funcao com
-- SECURITY DEFINER -- corre com os poderes de quem a criou (o postgres, via
-- SQL Editor ou Management API), e so confia no que o chamador mandou: o
-- auth.uid() da sessao dele.
--
-- O que impede abusos:
--   * sem sessao (a anon key sozinha) auth.uid() e null -> false, nada corre;
--   * com sessao, o id vem do JWT, e todos os delete sao por esse id: ninguem
--     apaga outro utilizador nem as linhas de outro;
--   * as tabelas de auth (identities, sessions, refresh_tokens) apagam em
--     cascade pela chave do utilizador;
--   * o corpo e uma transacao: se o delete de auth.users falhar, os dados do
--     app em cima tambem voltam para tras.
--
-- Idempotente: create or replace + grant repetido. Corra pelo
-- ./scripts/publicar-sql.sh, que e o que o workflow faz na nuvem.
-- ============================================================

create or replace function public.delete_my_account()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  meu_id text := nullif(auth.uid()::text, '');
begin
  if meu_id is null then
    return false;
  end if;

  delete from public.virgin_memory where user_id = meu_id;
  delete from public.tracks where user_id = meu_id;
  delete from public.notes where user_id = meu_id;
  delete from public.waypoints where user_id = meu_id;
  delete from public.crashes where user_id = meu_id;
  delete from public.live_points where user_id = meu_id;
  delete from public.live_shares where user_id = meu_id;
  delete from public.track_shares where user_id = meu_id;

  delete from auth.users where id = meu_id::uuid;

  return true;
end;
$$;

-- O app fala com a anon key e uma sessao anonima; precisa de poder chamar.
grant execute on function public.delete_my_account() to anon, authenticated;

