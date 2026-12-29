-- ============================================================================
-- Meu progresso: banco, regras de acesso (RLS) e espaço privado de fotos.
--
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez: o script é reexecutável.
--
-- IMPORTANTE: este arquivo NÃO contém e-mails. Os e-mails liberados são
-- inseridos à parte, direto no SQL Editor (veja o README, passo 1.4).
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. E-mails liberados para criar conta
--    A tabela fica trancada: RLS ligado, sem nenhuma policy e sem permissão
--    para anon/authenticated. Só o painel/SQL Editor e a função abaixo leem.
-- ----------------------------------------------------------------------------
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(btrim(email)))
);

alter table public.allowed_emails enable row level security;
revoke all on public.allowed_emails from anon, authenticated;


-- Bloqueia a criação de qualquer usuário (e-mail/senha OU Google) cujo e-mail
-- não esteja na lista. Roda dentro do banco, então não dá para burlar pelo app.
create or replace function public.bloquear_email_nao_liberado()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is null
     or not exists (
       select 1 from public.allowed_emails
       where email = lower(btrim(new.email))
     )
  then
    raise exception 'E-mail nao liberado para criar conta';
  end if;
  return new;
end;
$$;

revoke all on function public.bloquear_email_nao_liberado() from public, anon, authenticated;

drop trigger if exists bloquear_email_nao_liberado on auth.users;
create trigger bloquear_email_nao_liberado
  before insert on auth.users
  for each row execute function public.bloquear_email_nao_liberado();


-- ----------------------------------------------------------------------------
-- 2. Tabelas (cada linha pertence a um usuário)
-- ----------------------------------------------------------------------------

-- Registro semanal. media = [{ "id": "<caminho no storage>", "kind": "image|video" }]
create table if not exists public.checkins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date    date not null,
  weight  numeric(6,2) not null check (weight between 30 and 300),
  waist   numeric(6,2) check (waist  between 15 and 250),
  hip     numeric(6,2) check (hip    between 15 and 250),
  chest   numeric(6,2) check (chest  between 15 and 250),
  arm     numeric(6,2) check (arm    between 15 and 250),
  thigh   numeric(6,2) check (thigh  between 15 and 250),
  fat     numeric(5,2) check (fat    between 3 and 70),
  train   smallint     check (train  between 0 and 21),
  note    text         check (note is null or char_length(note) <= 5000),
  media   jsonb not null default '[]'::jsonb
          check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.diary (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date    date not null,
  text    text not null check (char_length(btrim(text)) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists diary_user_date_idx on public.diary (user_id, date desc);

-- Meta (uma por usuário)
create table if not exists public.goals (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  goal    numeric(6,2) not null check (goal between 30 and 300),
  date    date not null,
  height  numeric(5,1) check (height is null or height between 100 and 250),
  updated_at timestamptz not null default now()
);

create or replace function public.tocar_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists checkins_updated_at on public.checkins;
create trigger checkins_updated_at before update on public.checkins
  for each row execute function public.tocar_updated_at();
drop trigger if exists diary_updated_at on public.diary;
create trigger diary_updated_at before update on public.diary
  for each row execute function public.tocar_updated_at();
drop trigger if exists goals_updated_at on public.goals;
create trigger goals_updated_at before update on public.goals
  for each row execute function public.tocar_updated_at();


-- ----------------------------------------------------------------------------
-- 3. RLS: cada pessoa só enxerga e mexe no que é dela. anon não acessa nada.
-- ----------------------------------------------------------------------------
alter table public.checkins enable row level security;
alter table public.diary    enable row level security;
alter table public.goals    enable row level security;

revoke all on public.checkins, public.diary, public.goals from anon;
grant select, insert, update, delete on public.checkins, public.diary, public.goals to authenticated;

drop policy if exists checkins_dono on public.checkins;
create policy checkins_dono on public.checkins
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists diary_dono on public.diary;
create policy diary_dono on public.diary
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists goals_dono on public.goals;
create policy goals_dono on public.goals
  for all to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- ----------------------------------------------------------------------------
-- 4. Fotos e vídeos: bucket PRIVADO. Cada arquivo fica na pasta do dono
--    (<user_id>/<arquivo>) e só ele lê, grava ou apaga. O app mostra os
--    arquivos com links assinados que expiram em 1 hora.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progresso', 'progresso', false,
  33554432,  -- 32 MB por arquivo
  array['image/jpeg', 'video/mp4', 'video/webm']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists progresso_ler    on storage.objects;
drop policy if exists progresso_enviar on storage.objects;
drop policy if exists progresso_editar on storage.objects;
drop policy if exists progresso_apagar on storage.objects;

create policy progresso_ler on storage.objects
  for select to authenticated
  using (bucket_id = 'progresso' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy progresso_enviar on storage.objects
  for insert to authenticated
  with check (bucket_id = 'progresso' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy progresso_editar on storage.objects
  for update to authenticated
  using      (bucket_id = 'progresso' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'progresso' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy progresso_apagar on storage.objects
  for delete to authenticated
  using (bucket_id = 'progresso' and (storage.foldername(name))[1] = (select auth.uid())::text);
