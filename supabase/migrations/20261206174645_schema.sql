-- L16: tables and row-level security for Truck Town's rooms, runs and scores.
--
-- Access model:
--   * anon (not signed in) reads nothing. Guests sign in anonymously first (L17).
--   * Signed-in players read the lobby, nicknames, runs and scores, and change only
--     their own nickname and their own rooms.
--   * Claiming seats, starting runs and writing scores go through server functions
--     (L18, L20), so players get no direct write access to seats, runs or scores.
--   * Players append decisions to a run's event log only for their own seat, or for
--     an empty (bot) seat if they host the room.
--   * Admins read everything for the insights dashboard (L22).

create schema if not exists private;
grant usage on schema private to authenticated;

-- Tables in public are not open to the API roles unless granted below.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

create type public.app_role as enum ('player', 'admin');
create type public.room_status as enum ('open', 'playing', 'finished', 'closed');
create type public.event_kind as enum ('decision', 'infraction');

-- Players ------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 24),
  role public.app_role not null default 'player',
  created_at timestamptz not null default now()
);
comment on table public.profiles is 'One row per player. Deleting the auth user deletes the profile.';

-- Every new auth user gets a profile. The nickname comes from sign-in metadata (L17).
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted text := btrim(coalesce(new.raw_user_meta_data ->> 'nickname', ''));
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    case
      when char_length(wanted) between 1 and 24 then wanted
      else 'Guest ' || upper(substr(replace(new.id::text, '-', ''), 1, 4))
    end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;

-- Reference data -----------------------------------------------------------------------

-- The four towns and their seats. Must match seatsOf() in src/model/bots.ts:
-- src/lib/schema.test.ts checks it.
create table public.strategies (
  option_id text primary key,
  seats text[] not null check (cardinality(seats) between 2 and 8 and seats[1] = 'scania'),
  deliveries integer not null check (deliveries > 0)
);

insert into public.strategies (option_id, seats, deliveries) values
  ('better-freight-utilisation', array['scania', 'hauliers', 'technology-providers', 'freight-customers'], 9),
  ('multimodal-logistics', array['scania', 'railway-operators', 'hauliers', 'logistics-companies', 'energy-providers', 'freight-customers'], 15),
  ('flexible-freight-demand', array['scania', 'freight-customers', 'retailers', 'consumers', 'hauliers', 'logistics-companies'], 12),
  ('circular-vehicle-lifecycle', array['scania', 'hauliers', 'workshops', 'component-suppliers', 'remanufacturers', 'battery-suppliers', 'energy-storage', 'recyclers'], 18);

create table public.model_versions (
  version text primary key check (version ~ '^rdi-\d+\.\d+\.\d+$'),
  released_at timestamptz not null default now(),
  notes text
);

insert into public.model_versions (version, notes)
values ('rdi-1.0.0', 'First version. Spec: docs/model/RDI-spec-v1.md');

-- Rooms and seats ----------------------------------------------------------------------

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  -- Six characters without look-alikes (no 0, O, 1, I), easy to read out to a room.
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  option_id text not null references public.strategies (option_id),
  host_id uuid not null references public.profiles (id) on delete cascade,
  status public.room_status not null default 'open',
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  last_active_at timestamptz not null default now(),
  check (status = 'open' or started_at is not null or status = 'closed'),
  check (finished_at is null or started_at is not null)
);
create index rooms_open_idx on public.rooms (created_at desc) where status = 'open';
create index rooms_host_idx on public.rooms (host_id);

-- One row per seat, created with the room. The cap is the number of rows: a room can
-- never hold more players than its strategy has seats, and a seat holds one player.
create table public.seats (
  room_id uuid not null references public.rooms (id) on delete cascade,
  seat_key text not null,
  position smallint not null,
  user_id uuid references public.profiles (id) on delete set null,
  claimed_at timestamptz,
  primary key (room_id, seat_key),
  unique (room_id, user_id)
);
create index seats_user_idx on public.seats (user_id) where user_id is not null;

create function private.create_seats()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.seats (room_id, seat_key, position)
  select new.id, s.seat, s.n - 1
  from public.strategies st, unnest(st.seats) with ordinality as s (seat, n)
  where st.option_id = new.option_id;
  return new;
end;
$$;

create trigger on_room_created
after insert on public.rooms
for each row execute function private.create_seats();

-- A room's strategy is fixed once its seats exist.
create function private.keep_room_strategy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.option_id <> old.option_id or new.host_id <> old.host_id or new.code <> old.code then
    raise exception 'a room''s code, host and strategy cannot change';
  end if;
  return new;
end;
$$;

create trigger keep_room_strategy
before update on public.rooms
for each row execute function private.keep_room_strategy();

create function private.is_in_room(room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rooms where id = room and host_id = (select auth.uid())
  ) or exists (
    select 1 from public.seats where room_id = room and user_id = (select auth.uid())
  );
$$;

-- Runs, the event log and scores -------------------------------------------------------

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  -- Kept when a stale room is cleaned up, so history and leaderboards survive.
  room_id uuid references public.rooms (id) on delete set null,
  option_id text not null references public.strategies (option_id),
  model_version text not null references public.model_versions (version),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  clock_allowed_s integer check (clock_allowed_s > 0),
  clock_used_s integer check (clock_used_s >= 0),
  check (finished_at is null or finished_at >= started_at)
);
create index runs_room_idx on public.runs (room_id);
create index runs_option_idx on public.runs (option_id, started_at desc);

-- Append-only. One row per decision or infraction; the RunLog is rebuilt from these
-- in id order (L20). Payloads follow DecisionRecord and Infraction in src/model/types.ts.
create table public.run_events (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.runs (id) on delete cascade,
  kind public.event_kind not null,
  -- Seconds since the run started.
  at_s numeric(8, 2) not null check (at_s >= 0),
  -- The seat that decided, or the seat whose driver committed the infraction.
  seat_key text not null,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and case kind
      when 'decision' then
        payload ? 'rel'
        and payload ? 'decider'
        and jsonb_typeof(payload -> 'showedUp') = 'boolean'
        and payload ->> 'decider' = seat_key
        and (not payload ? 'share'
             or (jsonb_typeof(payload -> 'share') = 'number'
                 and (payload ->> 'share')::numeric between 0 and 1))
        and (not payload ? 'why' or char_length(payload ->> 'why') <= 280)
      when 'infraction' then
        payload ->> 'kind' in ('grass', 'collision', 'horn', 'speeding')
    end
  ),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index run_events_run_idx on public.run_events (run_id, id);

-- Written only by the server (L20), from the stored log, with the model version.
create table public.scores (
  run_id uuid primary key references public.runs (id) on delete cascade,
  model_version text not null references public.model_versions (version),
  rdi numeric(6, 3) not null check (rdi between 0 and 100),
  par numeric(6, 3) not null check (par between 0 and 100),
  par_share numeric(5, 4) not null check (par_share between 0 and 1),
  profit_index numeric(5, 4) not null check (profit_index between 0 and 1),
  planet_index numeric(5, 4) not null check (planet_index between 0 and 1),
  gap numeric(5, 4) not null check (gap between -1 and 1),
  score jsonb not null,
  computed_at timestamptz not null default now()
);
create index scores_par_share_idx on public.scores (par_share desc);

-- Row-level security -------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.strategies enable row level security;
alter table public.model_versions enable row level security;
alter table public.rooms enable row level security;
alter table public.seats enable row level security;
alter table public.runs enable row level security;
alter table public.run_events enable row level security;
alter table public.scores enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on function private.is_admin(), private.is_in_room(uuid) to authenticated;

grant select on public.profiles, public.strategies, public.model_versions, public.rooms,
  public.seats, public.runs, public.scores to authenticated;
grant update (nickname) on public.profiles to authenticated;
grant insert (code, option_id, host_id) on public.rooms to authenticated;
grant update (status, started_at, finished_at, last_active_at) on public.rooms to authenticated;
grant delete on public.rooms to authenticated;
grant select, insert (run_id, kind, at_s, seat_key, payload) on public.run_events to authenticated;

create policy "Players can see every nickname"
on public.profiles for select to authenticated using (true);

create policy "Players can rename themselves"
on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Players can see the towns"
on public.strategies for select to authenticated using (true);

create policy "Players can see model versions"
on public.model_versions for select to authenticated using (true);

create policy "Players can browse rooms"
on public.rooms for select to authenticated using (true);

create policy "Players can open a room they host"
on public.rooms for insert to authenticated
with check (host_id = (select auth.uid()) and status = 'open');

create policy "Hosts can update their room"
on public.rooms for update to authenticated
using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

create policy "Hosts can close their room"
on public.rooms for delete to authenticated
using (host_id = (select auth.uid()));

create policy "Players can see who sits where"
on public.seats for select to authenticated using (true);

create policy "Players can see runs"
on public.runs for select to authenticated using (true);

create policy "Players can see scores"
on public.scores for select to authenticated using (true);

create policy "Room members and admins can read a run's events"
on public.run_events for select to authenticated
using (
  (select private.is_admin())
  or exists (
    select 1 from public.runs r
    where r.id = run_id and r.room_id is not null and private.is_in_room(r.room_id)
  )
);

create policy "Players log events for their own seat, hosts for empty seats"
on public.run_events for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (
    select 1
    from public.runs r
    join public.rooms rm on rm.id = r.room_id
    join public.seats s on s.room_id = r.room_id and s.seat_key = run_events.seat_key
    where r.id = run_events.run_id
      and r.finished_at is null
      and rm.status = 'playing'
      and (
        s.user_id = (select auth.uid())
        or (s.user_id is null and rm.host_id = (select auth.uid()))
      )
  )
);
