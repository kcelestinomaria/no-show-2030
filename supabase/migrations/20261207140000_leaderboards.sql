-- L21: leaderboards and history.
--
-- Rooms are cleaned up after 30 days, but runs and scores stay. So a run keeps the
-- room's code and who played which seat, taken when the game starts. Deleting a player
-- (L23) removes their name from these copies too.
--
-- The leaderboard ranks on par share (rdi / par): towns differ in size, so par share
-- is the fair comparison. Ranks are within one model version, because a new model
-- version scores differently.

alter table public.runs
  add column room_code text,
  add column players jsonb not null default '[]'::jsonb
    check (jsonb_typeof(players) = 'array');

comment on column public.runs.players is
  'Who sat where when the game started: [{"seat": "scania", "id": "<user id>", "nickname": "Ada"}]. Empty seats were bots. The leaderboard shows seats and names only.';

create or replace function public.start_room(room_id uuid, clock_allowed_s integer default null)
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

  insert into public.runs (room_id, room_code, option_id, model_version, clock_allowed_s, players)
  values (
    target.id,
    target.code,
    target.option_id,
    (select version from public.model_versions order by released_at desc, version desc limit 1),
    clock_allowed_s,
    coalesce((
      select jsonb_agg(jsonb_build_object('seat', s.seat_key, 'id', p.id, 'nickname', p.nickname) order by s.position)
      from public.seats s join public.profiles p on p.id = s.user_id
      where s.room_id = target.id
    ), '[]'::jsonb)
  )
  returning * into run;

  update public.rooms
  set status = 'playing', started_at = now(), last_active_at = now()
  where id = target.id;
  return run;
end;
$$;

-- Every scored run, ranked overall and within its town. Readable by signed-in players,
-- with their own access rules (security_invoker).
create view public.leaderboard
with (security_invoker = true)
as
select
  r.id as run_id,
  r.option_id as town,
  r.room_id,
  r.room_code,
  -- Seats and names only: the ids stay in the table, for deleting a player (L23).
  coalesce((
    select jsonb_agg(p - 'id') from jsonb_array_elements(r.players) as p
  ), '[]'::jsonb) as players,
  r.finished_at,
  s.model_version,
  s.rdi,
  s.par,
  s.par_share,
  s.profit_index,
  s.planet_index,
  s.gap,
  rank() over (partition by s.model_version order by s.par_share desc) as overall_rank,
  rank() over (partition by s.model_version, r.option_id order by s.par_share desc) as town_rank
from public.runs r
join public.scores s on s.run_id = r.id;

grant select on public.leaderboard to authenticated;
