alter table public.dashboard_card_comments
  add column if not exists edited_at timestamptz,
  add column if not exists edited_by text,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by text;

drop policy if exists "Authenticated update dashboard_card_comments"
  on public.dashboard_card_comments;
create policy "Authenticated update dashboard_card_comments"
  on public.dashboard_card_comments
  for update
  to authenticated
  using (auth.uid() is not null)
  with check (auth.uid() is not null);

grant update on public.dashboard_card_comments to authenticated;