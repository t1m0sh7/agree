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

-- Новые функции вызывают только триггеры, остальным они закрыты.
revoke all on function private.limit_meetings(), private.limit_tasks() from public, anon, authenticated;

commit;
