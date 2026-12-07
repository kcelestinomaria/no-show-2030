-- L18: the rooms API. Create a room, claim a seat, start, end, reconnect, clean up.
--
-- The game calls these with supabase.rpc() (see src/lib/rooms.ts). Every change to a
-- room or a seat goes through them, so the rules hold however the API is called:
--   * a room has exactly its town's seats, and a seat holds one player;
--   * a player sits in one seat, in one open room at a time;
--   * only the host starts or ends the room, and starting creates the run;
--   * rooms nobody touches are cleaned up.
-- Errors use a short code as the message (such as 'seat-taken') and a sentence in the
-- detail, so the game can show its own text.

-- Players no longer write rooms directly: the functions below do it.
revoke insert, update, delete on public.rooms from authenticated;
drop policy "Players can open a room they host" on public.rooms;
drop policy "Hosts can update their room" on public.rooms;
drop policy "Hosts can close their room" on public.rooms;

-- Helpers --------------------------------------------------------------------------------

create function private.fail(code text, sentence text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = code, detail = sentence;
end;
$$;

-- The signed-in player's id. Fails for signed-out callers.
create function private.me()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid) then
    perform private.fail('signed-out', 'Sign in with a username first.');
  end if;
  return uid;
end;
$$;

-- Locks and returns a room, so changes to one room happen one at a time.
create function private.lock_room(room_id uuid)
returns public.rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_room public.rooms;
begin
  select * into found_room from public.rooms where id = room_id for update;
  if not found then
    perform private.fail('not-found', 'That room does not exist any more.');
  end if;
  return found_room;
end;
$$;

-- Create ---------------------------------------------------------------------------------

-- Opens a room for a town, with a fresh six-character code. The seats come with it.
create function public.create_room(town text)
returns public.rooms
language plpgsql
security definer
set search_path = ''
as $$
declare
  host uuid := private.me();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  new_code text;
  created public.rooms;
begin
  if not exists (select 1 from public.strategies where option_id = town) then
    perform private.fail('unknown-town', 'There is no town called ' || coalesce(town, 'null') || '.');
  end if;
  if (select count(*) from public.rooms
      where host_id = host and status in ('open', 'playing')) >= 3 then
    perform private.fail('too-many-rooms', 'You already host 3 rooms. End one first.');
  end if;

  for attempt in 1..20 loop
    select string_agg(substr(alphabet, 1 + floor(random() * 32)::integer, 1), '')
    into new_code
    from generate_series(1, 6);
    begin
      insert into public.rooms (code, option_id, host_id)
      values (new_code, town, host)
      returning * into created;
      return created;
    exception when unique_violation then
      null; -- The code is in use. Try another.
    end;
  end loop;
  raise exception 'could not find a free room code';
end;
$$;

-- Seats ----------------------------------------------------------------------------------

-- Sits the player in a seat. Moving seat in the lobby is the same call. Calling it for
-- the seat you already hold is how you reconnect, also after the room has started.
create function public.claim_seat(room_id uuid, seat text)
returns public.seats
language plpgsql
security definer
set search_path = ''
as $$
declare
  player uuid := private.me();
  target public.rooms := private.lock_room(room_id);
  result public.seats;
begin
  select * into result from public.seats s
  where s.room_id = target.id and s.seat_key = seat and s.user_id = player;
  if found then
    update public.rooms set last_active_at = now() where id = target.id;
    return result;
  end if;

  if target.status <> 'open' then
    perform private.fail('not-open', 'This room has started, so its seats are fixed.');
  end if;
  if not exists (select 1 from public.seats s where s.room_id = target.id and s.seat_key = seat) then
    perform private.fail('unknown-seat', 'This town has no seat called ' || coalesce(seat, 'null') || '.');
  end if;

  -- Stand up from any other seat in this room or in another open room.
  update public.seats s set user_id = null, claimed_at = null
  where s.user_id = player
    and (s.room_id = target.id
         or s.room_id in (select r.id from public.rooms r where r.status = 'open'));

  -- Only an empty seat can be taken. If two players try at once, the second finds it
  -- taken, and the error undoes their stand-up above.
  update public.seats s set user_id = player, claimed_at = now()
  where s.room_id = target.id and s.seat_key = seat and s.user_id is null
  returning * into result;
  if not found then
    perform private.fail('seat-taken', 'Someone else just took that seat.');
  end if;

  update public.rooms set last_active_at = now() where id = target.id;
  return result;
end;
$$;

-- Gives up the player's seat. During a game the seat goes to a bot.
create function public.leave_seat(room_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  player uuid := private.me();
begin
  update public.seats s set user_id = null, claimed_at = null
  where s.room_id = leave_seat.room_id and s.user_id = player;
end;
$$;

-- Start and end ---------------------------------------------------------------------------

-- The host starts the game. This creates the run that the event log is written to.
-- Empty seats are played by bots; if Scania's seat is empty, the host drives.
create function public.start_room(room_id uuid, clock_allowed_s integer default null)
returns public.runs
language plpgsql
security definer
set search_path = ''
as $$
declare
  player uuid := private.me();
  target public.rooms := private.lock_room(room_id);
  run public.runs;
begin
  if target.host_id <> player then
    perform private.fail('not-host', 'Only the host can start the room.');
  end if;
  if target.status <> 'open' then
    perform private.fail('not-open', 'This room has already started.');
  end if;

  insert into public.runs (room_id, option_id, model_version, clock_allowed_s)
  values (
    target.id,
    target.option_id,
    (select version from public.model_versions order by released_at desc, version desc limit 1),
    clock_allowed_s
  )
  returning * into run;

  update public.rooms
  set status = 'playing', started_at = now(), last_active_at = now()
  where id = target.id;
  return run;
end;
$$;

-- The host ends the room: a game in progress finishes, a room still in its lobby closes.
-- The score is worked out from the finished run on the server (L20).
create function public.end_room(room_id uuid, clock_used_s integer default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  player uuid := private.me();
  target public.rooms := private.lock_room(room_id);
begin
  if target.host_id <> player then
    perform private.fail('not-host', 'Only the host can end the room.');
  end if;
  if target.status = 'playing' then
    update public.runs r
    set finished_at = now(), clock_used_s = coalesce(end_room.clock_used_s, r.clock_used_s)
    where r.room_id = target.id and r.finished_at is null;
    update public.rooms set status = 'finished', finished_at = now(), last_active_at = now()
    where id = target.id;
  elsif target.status = 'open' then
    update public.rooms set status = 'closed', last_active_at = now() where id = target.id;
  end if;
end;
$$;

-- Reconnect and keep alive ----------------------------------------------------------------

-- The open or running room this player hosts or sits in, most recent first. The game
-- calls this on load to put a player back where they were after a reload.
create function public.my_room()
returns setof public.rooms
language sql
stable
security definer
set search_path = ''
as $$
  select r.*
  from public.rooms r
  where r.status in ('open', 'playing')
    and (r.host_id = (select auth.uid())
         or exists (select 1 from public.seats s
                    where s.room_id = r.id and s.user_id = (select auth.uid())))
  order by r.last_active_at desc
  limit 1;
$$;

-- Members call this about once a minute while the room is on screen, so the clean-up
-- below can tell a quiet room from an abandoned one.
create function public.touch_room(room_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.rooms r set last_active_at = now()
  where r.id = touch_room.room_id
    and r.status in ('open', 'playing')
    and private.is_in_room(r.id);
$$;

-- Clean-up -------------------------------------------------------------------------------

-- Lobbies idle for 2 hours are deleted. Games idle for 6 hours are closed and their
-- seats freed (the run and its log stay). Ended rooms are deleted after 30 days; their
-- runs and scores stay, for history and leaderboards.
create function private.clean_up_rooms()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.rooms
  where status = 'open' and last_active_at < now() - interval '2 hours';

  update public.seats s set user_id = null, claimed_at = null
  from public.rooms r
  where r.id = s.room_id and r.status = 'playing' and r.last_active_at < now() - interval '6 hours';
  update public.rooms set status = 'closed'
  where status = 'playing' and last_active_at < now() - interval '6 hours';

  delete from public.rooms
  where status in ('finished', 'closed') and last_active_at < now() - interval '30 days';
end;
$$;

-- Every 15 minutes, where pg_cron is available (it is on Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('clean-up-rooms', '*/15 * * * *', 'select private.clean_up_rooms()');
  end if;
end;
$$;

-- Live lobby -----------------------------------------------------------------------------

-- Lets the lobby hear seat and room changes (Supabase Realtime). Row-level security
-- still decides who receives what.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.rooms, public.seats;
  end if;
end;
$$;

-- Access -----------------------------------------------------------------------------------

revoke all on function
  private.fail(text, text), private.me(), private.lock_room(uuid), private.clean_up_rooms(),
  public.create_room(text), public.claim_seat(uuid, text), public.leave_seat(uuid),
  public.start_room(uuid, integer), public.end_room(uuid, integer), public.my_room(),
  public.touch_room(uuid)
from public, anon, authenticated;

grant execute on function
  public.create_room(text), public.claim_seat(uuid, text), public.leave_seat(uuid),
  public.start_room(uuid, integer), public.end_room(uuid, integer), public.my_room(),
  public.touch_room(uuid)
to authenticated;
