create table if not exists public.league (
  id integer primary key check (id = 1),
  revision integer not null default 0,
  league jsonb not null
);
alter table public.league enable row level security;
revoke all on public.league from anon, authenticated;
grant select, update on public.league to service_role;
insert into public.league (id, league)
values (1, '{"players":[],"games":[],"payments":[],"expenses":[]}')
on conflict (id) do nothing;
