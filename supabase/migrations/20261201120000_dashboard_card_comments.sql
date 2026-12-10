create table if not exists public.dashboard_card_comments (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null,
  is_duplicate boolean not null default false,
  body text not null,
  author text not null,
  created_at timestamptz not null default now(),
  is_initial_note boolean not null default false,
  constraint dashboard_card_comments_body_nonempty
    check (length(btrim(body)) > 0)
);

alter table public.dashboard_card_comments
  add column if not exists is_initial_note boolean not null default false;

create index if not exists dashboard_card_comments_card_lookup_idx
  on public.dashboard_card_comments (card_id, is_duplicate, created_at);

create unique index if not exists dashboard_card_comments_initial_note_idx
  on public.dashboard_card_comments (card_id, is_duplicate)
  where is_initial_note = true;

alter table public.dashboard_card_comments enable row level security;

drop policy if exists "Authenticated read dashboard_card_comments"
  on public.dashboard_card_comments;
create policy "Authenticated read dashboard_card_comments"
  on public.dashboard_card_comments
  for select
  to authenticated
  using (auth.uid() is not null);

drop policy if exists "Authenticated insert dashboard_card_comments"
  on public.dashboard_card_comments;
create policy "Authenticated insert dashboard_card_comments"
  on public.dashboard_card_comments
  for insert
  to authenticated
  with check (
    auth.uid() is not null
    and length(btrim(author)) > 0
    and length(btrim(body)) > 0
  );

grant select, insert on public.dashboard_card_comments to authenticated;

insert into public.dashboard_card_comments (
  card_id,
  is_duplicate,
  body,
  author,
  created_at,
  is_initial_note
)
select
  card.id,
  false,
  card.internal_note,
  coalesce(nullif(btrim(card.internal_note_updated_by), ''), nullif(btrim(card.updated_by), ''), 'Usuário'),
  coalesce(card.internal_note_updated_at, card.updated_at, now()),
  true
from public.dashboard_project_cards as card
where card.internal_note is not null
  and length(btrim(card.internal_note)) > 0
on conflict do nothing;

insert into public.dashboard_card_comments (
  card_id,
  is_duplicate,
  body,
  author,
  created_at,
  is_initial_note
)
select
  card.id,
  true,
  card.internal_note,
  coalesce(nullif(btrim(card.internal_note_updated_by), ''), nullif(btrim(card.updated_by), ''), 'Usuário'),
  coalesce(card.internal_note_updated_at, card.updated_at, now()),
  true
from public.dashboard_project_card_duplicates as card
where card.internal_note is not null
  and length(btrim(card.internal_note)) > 0
on conflict do nothing;