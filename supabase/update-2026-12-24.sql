-- Обновление базы, в которой уже выполнен прежний supabase/schema.sql.
-- Вставьте файл целиком в Supabase → SQL Editor и нажмите Run. Запускать повторно можно, данные остаются.
-- Для новой базы этот файл не нужен: в schema.sql всё это уже есть.

begin;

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

-- ---------- Счетчики: отдельный общий лимит для расшифровки аудио ----------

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

-- ---------- Права на новые функции ----------

revoke all on function private.limit_meetings(), private.limit_tasks() from public, anon, authenticated;
revoke all on function public.take_summary(text, int, int, text), public.return_summary(text, text)
  from public, anon, authenticated;
grant execute on function public.take_summary(text, int, int, text), public.return_summary(text, text) to service_role;

commit;

-- API узнает о новых функциях сразу.
notify pgrst, 'reload schema';
