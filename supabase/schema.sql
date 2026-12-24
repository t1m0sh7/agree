-- База «Договорились». Вставьте файл целиком в Supabase → SQL Editor и нажмите Run.
-- Запускать повторно можно: таблицы и данные остаются, функции и правила доступа обновляются.
--
-- Браузер ходит в базу напрямую с открытым ключом, поэтому доступ закрывают правила (RLS) в этом файле.
-- Гость (роль anon) к таблицам доступа не имеет.
-- Встреча либо личная (owner_id), либо командная (team_id), одновременно двух не бывает:
--   личную видит только владелец, командную видят только нынешние участники команды.

begin;

create schema if not exists private; -- вспомогательные функции, через API их вызвать нельзя

-- ---------- Таблицы ----------

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

-- user_id это первичный ключ: человек состоит только в одной команде.
create table if not exists public.team_members (
  user_id uuid primary key references auth.users on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now()
);
create index if not exists team_members_team_idx on public.team_members (team_id);

-- Сам токен не храним, только его хеш: по копии базы вступить в команду нельзя.
create table if not exists public.team_invites (
  token_hash bytea primary key,
  team_id uuid not null references public.teams on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);
create index if not exists team_invites_team_idx on public.team_invites (team_id);

create table if not exists public.meetings (
  id uuid primary key,
  owner_id uuid references auth.users on delete cascade,
  team_id uuid references public.teams on delete cascade,
  created_by uuid references auth.users on delete set null, -- автор; командная встреча переживает его уход
  title text not null check (char_length(title) between 1 and 200),
  meeting_date date not null,
  created_at timestamptz not null default now(),
  transcript text not null check (char_length(transcript) <= 100000),
  summary text not null check (char_length(summary) <= 10000),
  speakers jsonb not null default '[]'
    check (jsonb_typeof(speakers) = 'array' and char_length(speakers::text) <= 20000),
  constraint meetings_personal_or_team check (num_nonnulls(owner_id, team_id) = 1)
);
create index if not exists meetings_owner_idx on public.meetings (owner_id);
create index if not exists meetings_team_idx on public.meetings (team_id);
create index if not exists meetings_author_idx on public.meetings (created_by);

create table if not exists public.tasks (
  id uuid primary key,
  meeting_id uuid not null references public.meetings on delete cascade,
  position int not null default 1000000, -- добавленные вручную идут после найденных
  created_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 1000),
  assignee text check (char_length(assignee) <= 200),
  deadline text check (char_length(deadline) <= 500),
  due_date date,
  assigned_by text check (char_length(assigned_by) <= 200),
  approach text check (char_length(approach) <= 1000),
  quote text check (char_length(quote) <= 1000),
  done boolean not null default false,
  deleted_at timestamptz -- не null: задача в корзине
);
create index if not exists tasks_meeting_idx on public.tasks (meeting_id);

-- Счетчик разборов и расшифровок за день. subject: общий 'total' и 'audio-total', личный 'user:<id>', 'ip:<хеш>' и 'audio:<id>'.
create table if not exists public.daily_usage (
  day date not null,
  subject text not null,
  used int not null default 0,
  primary key (day, subject)
);

-- ---------- Допустимые значения ----------
-- Участник может писать в базу в обход интерфейса. Одна дата infinity ломала бы список всей команде.
-- not valid: правило действует на новые записи, а старые строки не мешают его добавить.

alter table public.meetings drop constraint if exists meetings_dates_check;
alter table public.meetings add constraint meetings_dates_check check (
  meeting_date between '2000-01-01' and '2099-12-31' and created_at between '2000-01-01' and '2100-01-01'
) not valid;

alter table public.meetings drop constraint if exists meetings_speakers_shape;
alter table public.meetings add constraint meetings_speakers_shape check (
  not jsonb_path_exists(speakers, '$[*] ? (@.type() != "object" || !(@.name.type() == "string"))')
) not valid;

alter table public.tasks drop constraint if exists tasks_dates_check;
alter table public.tasks add constraint tasks_dates_check check (
  due_date between '2000-01-01' and '2199-12-31' and deleted_at between '2000-01-01' and '2100-01-01'
) not valid;

-- ---------- Сколько записей можно хранить ----------
-- Не больше 500 встреч у автора и 500 задач во встрече: иначе один аккаунт заполнил бы всю базу.

create or replace function private.limit_meetings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.meetings where created_by = auth.uid()) > 500 then
    raise exception 'too_many_meetings';
  end if;
  return null;
end $$;

create or replace function private.limit_tasks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.tasks where meeting_id in (select meeting_id from added)
    group by meeting_id having count(*) > 500
  ) then
    raise exception 'too_many_tasks';
  end if;
  return null;
end $$;

drop trigger if exists limit_meetings on public.meetings;
create trigger limit_meetings after insert on public.meetings
  for each statement execute function private.limit_meetings();

drop trigger if exists limit_tasks on public.tasks;
create trigger limit_tasks after insert on public.tasks
  referencing new table as added -- строки, которые добавил этот запрос
  for each statement execute function private.limit_tasks();

-- ---------- Права: сначала закрываем всё, потом открываем нужное ----------

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.meetings enable row level security;
alter table public.tasks enable row level security;
alter table public.daily_usage enable row level security;

revoke all on public.teams, public.team_members, public.team_invites, public.meetings, public.tasks,
  public.daily_usage from public, anon, authenticated;

grant select on public.teams, public.team_members to authenticated;
grant select, insert, delete on public.meetings, public.tasks to authenticated;
-- Владельца, команду и автора напрямую менять нельзя: для этого есть share_meeting.
grant update (title, meeting_date, summary, speakers) on public.meetings to authenticated;
grant update (title, assignee, deadline, due_date, assigned_by, approach, quote, done, deleted_at)
  on public.tasks to authenticated;

-- ---------- Кто участник ----------
-- security definer: функция читает team_members в обход правил, иначе правила ссылались бы сами на себя.

create or replace function private.is_member(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members where team_id = p_team and user_id = (select auth.uid())
  );
$$;

create or replace function private.is_owner(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

-- ---------- Правила строк ----------

drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams for select to authenticated
  using (private.is_member(id));

drop policy if exists members_select on public.team_members;
create policy members_select on public.team_members for select to authenticated
  using (private.is_member(team_id));

drop policy if exists meetings_select on public.meetings;
create policy meetings_select on public.meetings for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_member(team_id));

-- Новая встреча всегда личная и всегда от своего имени.
drop policy if exists meetings_insert on public.meetings;
create policy meetings_insert on public.meetings for insert to authenticated
  with check (owner_id = (select auth.uid()) and created_by = (select auth.uid()) and team_id is null);

drop policy if exists meetings_update on public.meetings;
create policy meetings_update on public.meetings for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_member(team_id));

-- Командную встречу удаляет ее автор, пока он в команде, или владелец команды.
drop policy if exists meetings_delete on public.meetings;
create policy meetings_delete on public.meetings for delete to authenticated
  using (
    owner_id = (select auth.uid())
    or private.is_owner(team_id)
    or (created_by = (select auth.uid()) and private.is_member(team_id))
  );

-- Задача доступна тому, кому доступна встреча: запрос к meetings сам проходит через правила выше.
drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks for all to authenticated
  using (exists (select 1 from public.meetings m where m.id = meeting_id))
  with check (exists (select 1 from public.meetings m where m.id = meeting_id));

-- ---------- Встречи ----------

-- Сохраняет встречу с задачами целиком или никак. Работает с правами вызвавшего, правила действуют.
-- Повторное сохранение обновляет поля; задачи, которых нет в списке, не удаляет.
create or replace function public.save_meeting(p_meeting jsonb, p_tasks jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := (p_meeting->>'id')::uuid;
begin
  insert into public.meetings
    (id, owner_id, created_by, title, meeting_date, created_at, transcript, summary, speakers)
  values (
    v_id, auth.uid(), auth.uid(), left(p_meeting->>'title', 200), (p_meeting->>'meeting_date')::date,
    (p_meeting->>'created_at')::timestamptz, p_meeting->>'transcript', p_meeting->>'summary',
    p_meeting->'speakers'
  )
  on conflict (id) do nothing;

  update public.meetings set
    title = left(p_meeting->>'title', 200),
    meeting_date = (p_meeting->>'meeting_date')::date,
    summary = p_meeting->>'summary',
    speakers = p_meeting->'speakers'
  where id = v_id;
  if not found then raise exception 'not_allowed'; end if; -- встреча с таким id есть, но чужая

  update public.tasks t set
    title = r.title, assignee = r.assignee, deadline = r.deadline, due_date = r.due_date,
    assigned_by = r.assigned_by, approach = r.approach, quote = r.quote, done = r.done,
    deleted_at = r.deleted_at
  from jsonb_populate_recordset(null::public.tasks, p_tasks) r
  where t.id = r.id and t.meeting_id = v_id;

  insert into public.tasks
    (id, meeting_id, position, title, assignee, deadline, due_date, assigned_by, approach, quote, done, deleted_at)
  select r.id, v_id, r.position, r.title, r.assignee, r.deadline, r.due_date, r.assigned_by, r.approach,
    r.quote, r.done, r.deleted_at
  from jsonb_populate_recordset(null::public.tasks, p_tasks) r
  where not exists (select 1 from public.tasks t where t.id = r.id and t.meeting_id = v_id);
end $$;

-- Открывает встречу команде (p_team) или возвращает в личные (null). Может только автор.
create or replace function public.share_meeting(p_meeting uuid, p_team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_team is not null and not private.is_member(p_team) then raise exception 'not_allowed'; end if;
  update public.meetings set
    team_id = p_team,
    owner_id = case when p_team is null then auth.uid() end
  where id = p_meeting and created_by = auth.uid()
    and (owner_id = auth.uid() or private.is_member(team_id)); -- ушедший автор общую уже не заберет
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- ---------- Команда ----------

create or replace function public.create_team(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_team uuid;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  insert into public.teams (name) values (trim(p_name)) returning id into v_team;
  insert into public.team_members (team_id, user_id, role) values (v_team, auth.uid(), 'owner');
  return v_team;
exception when unique_violation then
  raise exception 'already_in_team';
end $$;

-- Почта лежит в закрытой схеме auth. Отдаем ее только участникам той же команды.
create or replace function public.list_team_members(p_team uuid)
returns table (user_id uuid, email text, role text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role
  from public.team_members m join auth.users u on u.id = m.user_id
  where m.team_id = p_team and private.is_member(p_team)
  order by m.joined_at;
$$;

create or replace function public.transfer_ownership(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Блокировка: пока передаем права, никто не уйдет и не передаст их еще раз.
  perform 1 from public.teams where id = p_team for update;
  if not private.is_owner(p_team) or not exists (
    select 1 from public.team_members where team_id = p_team and user_id = p_user
  ) then
    raise exception 'not_allowed';
  end if;
  update public.team_members set role = case when user_id = p_user then 'owner' else 'member' end
  where team_id = p_team;
end $$;

-- Уйти может каждый сам, убрать другого может только владелец.
create or replace function public.remove_member(p_team uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or (p_user <> auth.uid() and not private.is_owner(p_team)) then
    raise exception 'not_allowed';
  end if;
  delete from public.team_members where team_id = p_team and user_id = p_user;
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- Срабатывает при любом уходе: сам ушел, убрали, удалил аккаунт.
create or replace function private.after_member_leaves() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Та же блокировка, что при передаче прав. Строки нет: удаляют саму команду.
  perform 1 from public.teams where id = old.team_id for update;
  if not found then return null; end if;

  -- Ушедший мог сохранить ссылку-приглашение и вернуться по ней, поэтому гасим неиспользованные.
  delete from public.team_invites where team_id = old.team_id and used_at is null;

  if exists (select 1 from public.team_members where team_id = old.team_id and role = 'owner') then
    return null;
  end if;
  if exists (select 1 from public.team_members where team_id = old.team_id) then
    raise exception 'last_owner'; -- люди остались, а владельца нет: сначала надо передать права
  end if;

  -- Ушел единственный участник: его встречи снова личные, пустую команду убираем.
  if exists (select 1 from auth.users where id = old.user_id) then
    update public.meetings set owner_id = created_by, team_id = null
    where team_id = old.team_id and created_by = old.user_id;
  end if;
  delete from public.teams where id = old.team_id;
  return null;
end $$;

drop trigger if exists after_member_leaves on public.team_members;
create trigger after_member_leaves after delete on public.team_members
  for each row execute function private.after_member_leaves();

-- ---------- Приглашения ----------

create or replace function private.hash_token(p_token text) returns bytea
language sql immutable set search_path = '' as $$ select sha256(convert_to(p_token, 'UTF8')) $$;

-- Возвращает токен для ссылки /invite/<токен>. Второй раз его получить нельзя, только создать новый.
create or replace function public.create_invite(p_team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not private.is_owner(p_team) then raise exception 'not_allowed'; end if;
  insert into public.team_invites (token_hash, team_id) values (private.hash_token(v_token), p_team);
  return v_token;
end $$;

-- Что показать до согласия. Доступно и гостю: угадать токен нельзя.
create or replace function public.get_invite(p_token text) returns table (team_name text, state text)
language sql stable security definer set search_path = '' as $$
  select t.name,
    case when i.used_at is not null then 'used' when i.expires_at <= now() then 'expired' else 'ok' end
  from public.team_invites i join public.teams t on t.id = i.team_id
  where i.token_hash = private.hash_token(p_token);
$$;

create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.team_invites;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  -- for update: по одной ссылке двое одновременно не вступят.
  select * into v_invite from public.team_invites
  where token_hash = private.hash_token(p_token) for update;
  if not found then raise exception 'invite_not_found'; end if;
  if private.is_member(v_invite.team_id) then return v_invite.team_id; end if; -- повторное нажатие
  if v_invite.used_at is not null then raise exception 'invite_used'; end if;
  if v_invite.expires_at <= now() then raise exception 'invite_expired'; end if;
  insert into public.team_members (team_id, user_id, role) values (v_invite.team_id, auth.uid(), 'member');
  update public.team_invites set used_at = now() where token_hash = v_invite.token_hash;
  return v_invite.team_id;
exception when unique_violation then
  raise exception 'already_in_team'; -- состоит в другой команде
end $$;

-- ---------- Только для сервера (SUPABASE_SECRET_KEY) ----------

-- Прежние версии с другим числом параметров: иначе остались бы две функции с одним именем.
drop function if exists public.take_summary(text, int, int);
drop function if exists public.return_summary(text);

-- Занимает одну попытку. Ответ: 'ok', 'subject' (кончился личный лимит) или 'total' (общий на день).
-- p_total: какой общий счетчик. У разборов 'total', у расшифровки аудио 'audio-total'.
create or replace function public.take_summary(
  p_subject text, p_limit int, p_total_limit int, p_total text default 'total'
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_total int;
begin
  delete from public.daily_usage where day < v_day - 7; -- хеши адресов дольше недели не храним
  insert into public.daily_usage (day, subject) values (v_day, p_total) on conflict do nothing;
  -- Общая строка заблокирована до конца функции, поэтому одновременные запросы лимит не обойдут.
  select used into v_total from public.daily_usage where day = v_day and subject = p_total for update;
  if v_total >= p_total_limit then return 'total'; end if;
  insert into public.daily_usage (day, subject) values (v_day, p_subject) on conflict do nothing;
  update public.daily_usage set used = used + 1
  where day = v_day and subject = p_subject and used < p_limit;
  if not found then return 'subject'; end if;
  update public.daily_usage set used = used + 1 where day = v_day and subject = p_total;
  return 'ok';
end $$;

-- Возвращает личную попытку. Общую тоже, если назван p_total: так делают, когда денег точно не взяли.
create or replace function public.return_summary(p_subject text, p_total text default null) returns void
language sql security definer set search_path = '' as $$
  update public.daily_usage set used = greatest(used - 1, 0)
  where day = (now() at time zone 'utc')::date and subject in (p_subject, p_total);
$$;

-- Владелец команды, где есть кто-то еще, не может удалить аккаунт, пока не передаст права.
create or replace function public.must_transfer_team(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members me join public.team_members other on other.team_id = me.team_id
    where me.user_id = p_user and me.role = 'owner' and other.user_id <> p_user
  );
$$;

-- ---------- Кто какие функции может вызвать ----------
-- По умолчанию Postgres разрешает новую функцию всем, поэтому сначала запрещаем.

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function
  public.save_meeting(jsonb, jsonb), public.share_meeting(uuid, uuid), public.create_team(text),
  public.list_team_members(uuid), public.transfer_ownership(uuid, uuid), public.remove_member(uuid, uuid),
  public.create_invite(uuid), public.get_invite(text), public.accept_invite(text),
  public.take_summary(text, int, int, text), public.return_summary(text, text), public.must_transfer_team(uuid)
from public, anon, authenticated;

-- Правила строк выполняются от имени пользователя, поэтому эти две функции ему нужны.
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid), private.is_owner(uuid) to authenticated;

grant execute on function
  public.save_meeting(jsonb, jsonb), public.share_meeting(uuid, uuid), public.create_team(text),
  public.list_team_members(uuid), public.transfer_ownership(uuid, uuid), public.remove_member(uuid, uuid),
  public.create_invite(uuid), public.get_invite(text), public.accept_invite(text)
to authenticated;
grant execute on function public.get_invite(text) to anon;
grant execute on function
  public.take_summary(text, int, int, text), public.return_summary(text, text), public.must_transfer_team(uuid)
to service_role;

commit;

-- API узнает о новых таблицах и функциях сразу.
notify pgrst, 'reload schema';
