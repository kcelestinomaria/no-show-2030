-- L21: leaderboards and history. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.call_as(uid uuid, sql text) returns text
language plpgsql as $$
declare
  result text;
begin
  perform set_config('role', case when uid is null then 'anon' else 'authenticated' end, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute sql into result;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return result;
end;
$$;

-- Setup calls go through this, so they print nothing: pg_prove reads every printed line
-- as test output, and a stray "ok" would count as a test.
create function pg_temp.do_as(uid uuid, sql text) returns void
language plpgsql as $$
begin
  perform pg_temp.call_as(uid, sql);
end;
$$;

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000001a0', '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-0000000001b0', '{"nickname": "Bo"}');

-- Ada hosts two games in different towns; Bo sits in the first.
select pg_temp.do_as('00000000-0000-0000-0000-0000000001a0',
  'select id::text from create_room(''better-freight-utilisation'')');
select pg_temp.do_as('00000000-0000-0000-0000-0000000001a0',
  'select id::text from create_room(''multimodal-logistics'')');
create temp table game as
select id, option_id, code from rooms order by option_id;
grant select on game to authenticated;

select pg_temp.do_as('00000000-0000-0000-0000-0000000001b0',
  format('select seat_key from claim_seat(%L, ''hauliers'')', (select id from game where option_id = 'better-freight-utilisation')));
select pg_temp.do_as('00000000-0000-0000-0000-0000000001a0',
  format('select seat_key from claim_seat(%L, ''scania'')', (select id from game where option_id = 'better-freight-utilisation')));
select pg_temp.do_as('00000000-0000-0000-0000-0000000001a0',
  format('select id::text from start_room(%L)', id)) from game;

select is(
  (select players from runs where option_id = 'better-freight-utilisation'),
  '[{"seat": "scania", "id": "00000000-0000-0000-0000-0000000001a0", "nickname": "Ada"},
    {"seat": "hauliers", "id": "00000000-0000-0000-0000-0000000001b0", "nickname": "Bo"}]'::jsonb,
  'a run remembers who sat where, in seat order');
select is((select room_code from runs where option_id = 'better-freight-utilisation'),
  (select code from game where option_id = 'better-freight-utilisation'),
  'and the room''s code');
select is((select players from runs where option_id = 'multimodal-logistics'), '[]'::jsonb,
  'a room of bots has no players to list');

-- Scores are written by the server (L20). Better Freight scores lower in points but
-- higher against its par.
insert into scores (run_id, model_version, rdi, par, par_share, profit_index, planet_index, gap, score)
select id, 'rdi-1.0.0',
  case option_id when 'better-freight-utilisation' then 40 else 60 end,
  case option_id when 'better-freight-utilisation' then 50 else 90 end,
  case option_id when 'better-freight-utilisation' then 0.8 else 0.6667 end,
  0.5, 0.5, 0, '{}'
from runs;

select is(pg_temp.call_as('00000000-0000-0000-0000-0000000001b0',
    'select town from leaderboard where overall_rank = 1'),
  'better-freight-utilisation', 'the leaderboard ranks on par share, not raw points');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000001b0',
    'select count(*)::text from leaderboard where town_rank = 1'),
  '2', 'each town has its own first place');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000001b0',
    'select players::text from leaderboard where town = ''better-freight-utilisation'''),
  '[{"seat": "scania", "nickname": "Ada"}, {"seat": "hauliers", "nickname": "Bo"}]',
  'the leaderboard shows seats and names, not player ids');
select throws_ok($$select pg_temp.call_as(null, 'select count(*)::text from leaderboard')$$,
  '42501', null, 'signed-out visitors cannot read the leaderboard');

-- History outlives the room.
delete from rooms;
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000001b0',
    'select count(*)::text from leaderboard'),
  '2', 'scores stay on the leaderboard after their rooms are cleaned up');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000001b0',
    'select players->1->>''nickname'' from leaderboard where town = ''better-freight-utilisation'''),
  'Bo', 'with the names of who played');

select * from finish();
rollback;
