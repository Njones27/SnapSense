-- SnapSense stores plain totals and one row of settings. It never stores photos,
-- labels, names, IP addresses or device ids.
--
-- Only the server route reaches these tables. It signs its requests as
-- service_role, so anon and authenticated get no grants and no policies.

create table public.settings (
  id                boolean primary key default true check (id),
  is_open           boolean not null default true,
  event_name        text not null default 'Everyday'
                    check (char_length(event_name) between 1 and 40),
  daily_photo_limit integer not null default 2000
                    check (daily_photo_limit between 0 and 20000),
  updated_at        timestamptz not null default now()
);
insert into public.settings default values;

create table public.counters (
  event_name text   not null,
  day        date   not null,
  kind       text   not null check (kind in (
    'session', 'second_photo', 'photo', 'snap',
    'flagged', 'person', 'question', 'error',
    'under_5s', 'over_5s',
    'got_it', 'stumped', 'quiz_right', 'quiz_wrong'
  )),
  total      bigint not null default 0,
  primary key (event_name, day, kind)
);

create table public.daily_usage (
  day    date primary key,
  photos integer not null default 0
);

alter table public.settings    enable row level security;
alter table public.counters    enable row level security;
alter table public.daily_usage enable row level security;

grant select, update         on public.settings    to service_role;
grant select, insert, update on public.counters    to service_role;
grant select, insert, update on public.daily_usage to service_role;

-- Days follow Kentucky time, so an event never splits in two at midnight UTC.
create function public.local_day() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'America/New_York')::date $$;

create function public.add_count(p_kind text) returns void
language sql set search_path = ''
as $$
  insert into public.counters as c (event_name, day, kind, total)
  select s.event_name, public.local_day(), p_kind, 1 from public.settings s
  on conflict (event_name, day, kind) do update set total = c.total + 1
$$;

-- Called before any paid AWS call. Answers 'ok', 'closed' or 'limit'. The photo is
-- counted in the same statement that checks the limit, so many phones at once
-- can't slip past it.
create function public.start_photo(p_source text, p_photo_number integer) returns text
language plpgsql set search_path = ''
as $$
declare
  s public.settings;
  taken integer;
begin
  select * into s from public.settings;
  if not s.is_open then return 'closed'; end if;
  if s.daily_photo_limit < 1 then return 'limit'; end if;

  insert into public.daily_usage as u (day, photos) values (public.local_day(), 1)
  on conflict (day) do update set photos = u.photos + 1
    where u.photos < s.daily_photo_limit
  returning photos into taken;
  if taken is null then return 'limit'; end if;

  if p_source = 'station' then
    perform public.add_count('snap');
  else
    perform public.add_count('photo');
    if p_photo_number = 1 then perform public.add_count('session'); end if;
    if p_photo_number = 2 then perform public.add_count('second_photo'); end if;
  end if;
  return 'ok';
end
$$;

revoke execute on function public.local_day()                from public;
revoke execute on function public.add_count(text)            from public;
revoke execute on function public.start_photo(text, integer) from public;
grant execute on function public.local_day()                 to service_role;
grant execute on function public.add_count(text)             to service_role;
grant execute on function public.start_photo(text, integer)  to service_role;
