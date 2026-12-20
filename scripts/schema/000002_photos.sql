-- =====...=============================================================
-- photos: bytes das fotos das notas e dos POIs das trilhas (ideia #113)
-- =====...=============================================================
-- O que sincronizava até aqui era o CAMINHO local da foto (`photoPath`),
-- não os bytes: num aparelho novo o caminho não existe e a foto desaparecia.
-- Esta tabela guarda os bytes (base64) para as fotos sobreviverem à troca de
-- aparelho. O `photoRef` que viaja no `data` da nota/trilha aponta para o `id`
-- desta tabela.
--
-- `data` é `text` (base64), não `jsonb`: é um blob opaco, e o supabase-js
-- devolve-o como string sem conversão. A PK é composta `(user_id, id)`: dois
-- aparelhos anónimos geram ids de nota aleatórios, e uma PK só por `id`
-- deixava um upsert de outro dono colidir com a linha de alguém.
--
-- O app faz upsert com onConflict('user_id,id') em {user_id, id, data, updated_at}.
create table if not exists public.photos (
  user_id text not null,
  id text not null,
  data text,
  updated_at timestamptz not null default now(),
  constraint photos_pkey primary key (user_id, id)
);
create index if not exists photos_user_id_idx on public.photos (user_id);

alter table photos enable row level security;

drop policy if exists "own_select_photos" on photos;
create policy "own_select_photos"
on photos for select
using (user_id::text = auth.uid()::text);

drop policy if exists "own_insert_photos" on photos;
create policy "own_insert_photos"
on photos for insert
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_update_photos" on photos;
create policy "own_update_photos"
on photos for update
using (user_id::text = auth.uid()::text)
with check (user_id::text = auth.uid()::text);

drop policy if exists "own_delete_photos" on photos;
create policy "own_delete_photos"
on photos for delete
using (user_id::text = auth.uid()::text);