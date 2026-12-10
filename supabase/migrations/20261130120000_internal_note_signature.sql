alter table public.dashboard_project_cards
  add column if not exists internal_note_updated_by text,
  add column if not exists internal_note_updated_at timestamptz;

alter table public.dashboard_project_card_duplicates
  add column if not exists internal_note_updated_by text,
  add column if not exists internal_note_updated_at timestamptz;

update public.dashboard_project_cards
set
  internal_note_updated_by = coalesce(internal_note_updated_by, updated_by),
  internal_note_updated_at = coalesce(internal_note_updated_at, updated_at)
where internal_note is not null
  and (internal_note_updated_by is null or internal_note_updated_at is null);

update public.dashboard_project_card_duplicates
set
  internal_note_updated_by = coalesce(internal_note_updated_by, updated_by),
  internal_note_updated_at = coalesce(internal_note_updated_at, updated_at)
where internal_note is not null
  and (internal_note_updated_by is null or internal_note_updated_at is null);