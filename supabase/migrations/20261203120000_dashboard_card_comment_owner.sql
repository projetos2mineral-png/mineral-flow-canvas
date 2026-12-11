alter table public.dashboard_card_comments
  add column if not exists author_user_id uuid references auth.users(id) on delete set null;

alter table public.dashboard_card_comments
  alter column author_user_id set default auth.uid();

with matching_users as (
  select
    lower(btrim(name)) as normalized_name,
    min(auth_user_id::text)::uuid as auth_user_id
  from public.dashboard_users
  where auth_user_id is not null
    and nullif(btrim(name), '') is not null
  group by lower(btrim(name))
  having count(distinct auth_user_id) = 1
)
update public.dashboard_card_comments as comment
set author_user_id = matching_users.auth_user_id
from matching_users
where comment.author_user_id is null
  and lower(btrim(comment.author)) = matching_users.normalized_name;

create or replace function public.enforce_dashboard_card_comment_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.author_user_id := auth.uid();
    return new;
  end if;

  if new.author_user_id is distinct from old.author_user_id then
    raise exception 'O autor do comentário não pode ser alterado.';
  end if;

  if new.body is distinct from old.body
    and old.author_user_id is distinct from auth.uid() then
    raise exception 'Somente o autor pode editar este comentário.';
  end if;

  return new;
end;
$$;

drop trigger if exists dashboard_card_comments_owner_guard
  on public.dashboard_card_comments;
create trigger dashboard_card_comments_owner_guard
  before insert or update on public.dashboard_card_comments
  for each row
  execute function public.enforce_dashboard_card_comment_owner();

drop policy if exists "Authenticated insert dashboard_card_comments"
  on public.dashboard_card_comments;
create policy "Authenticated insert dashboard_card_comments"
  on public.dashboard_card_comments
  for insert
  to authenticated
  with check (
    auth.uid() is not null
    and author_user_id = auth.uid()
    and length(btrim(author)) > 0
    and length(btrim(body)) > 0
  );