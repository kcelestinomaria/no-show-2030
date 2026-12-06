-- L16: who can read and write what. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- Run a statement as a signed-in user (or as anon when uid is null), then switch back.
-- Role changes roll back with the statement if it fails.
create function pg_temp.as_user(uid uuid, sql text) returns integer
language plpgsql as $$
declare
  n integer;
begin
  perform set_config('role', case when uid is null then 'anon' else 'authenticated' end, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute sql;
  get diagnostics n = row_count;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return n;
end;
$$;

create function pg_temp.count_as(uid uuid, sql text) returns bigint
language plpgsql as $$
declare
  n bigint;
begin
  perform set_config('role', case when uid is null then 'anon' else 'authenticated' end, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'select count(*) from (' || sql || ') q' into n;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return n;
end;
$$;

-- Three players: Ada hosts, Bo joins, Cy is not in the room.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-00000000000b', '{"nickname": "  "}'),
  ('00000000-0000-0000-0000-00000000000c', '{}');

-- Profiles -----------------------------------------------------------------------------

select is((select nickname from profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Ada', 'a new user gets a profile with the nickname they chose');
select is((select nickname from profiles where id = '00000000-0000-0000-0000-00000000000b'),
  'Guest 0000', 'a blank nickname becomes a guest name');
select is((select role from profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'player'::app_role, 'new users are players, not admins');

select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
  $$update profiles set nickname = 'Ada L' where id = '00000000-0000-0000-0000-00000000000a'$$),
  1, 'a player can rename themselves');
select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
  $$update profiles set nickname = 'Bo was here' where id = '00000000-0000-0000-0000-00000000000b'$$),
  0, 'a player cannot rename someone else');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'update profiles set role = ''admin'' where id = ''00000000-0000-0000-0000-00000000000a''')$$,
  '42501', null, 'a player cannot make themselves an admin');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'update profiles set nickname = '''' where id = ''00000000-0000-0000-0000-00000000000a''')$$,
  '23514', null, 'a nickname cannot be empty');
select throws_ok($$select pg_temp.count_as(null, 'select 1 from profiles')$$,
  '42501', null, 'signed-out visitors cannot read profiles');
select throws_ok($$select pg_temp.count_as(null, 'select 1 from rooms')$$,
  '42501', null, 'signed-out visitors cannot read rooms');

-- Rooms and seats ----------------------------------------------------------------------

select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
  $$insert into rooms (code, option_id, host_id)
    values ('ABCDEF', 'better-freight-utilisation', '00000000-0000-0000-0000-00000000000a')$$),
  1, 'a player can open a room they host');
select is((select count(*) from seats s join rooms r on r.id = s.room_id where r.code = 'ABCDEF'),
  4::bigint, 'a Better Freight Utilisation room gets exactly 4 seats');
select is((select seat_key from seats s join rooms r on r.id = s.room_id
  where r.code = 'ABCDEF' and s.position = 0), 'scania', 'the first seat is Scania');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into rooms (code, option_id, host_id) values (''GHJKLM'', ''multimodal-logistics'', ''00000000-0000-0000-0000-00000000000b'')')$$,
  '42501', null, 'a player cannot open a room in someone else''s name');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into rooms (code, option_id, host_id) values (''ABC0EF'', ''multimodal-logistics'', ''00000000-0000-0000-0000-00000000000a'')')$$,
  '23514', null, 'room codes leave out look-alike characters');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into rooms (code, option_id, host_id) values (''ABCDEF'', ''multimodal-logistics'', ''00000000-0000-0000-0000-00000000000a'')')$$,
  '23505', null, 'two rooms cannot share a code');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into rooms (code, option_id, host_id) values (''QRSTUV'', ''no-such-town'', ''00000000-0000-0000-0000-00000000000a'')')$$,
  '23503', null, 'a room needs a real town');
select is(pg_temp.count_as('00000000-0000-0000-0000-00000000000c', 'select 1 from rooms'),
  1::bigint, 'any signed-in player can browse rooms');
select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000c',
  $$update rooms set status = 'closed' where code = 'ABCDEF'$$),
  0, 'only the host can change a room');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'update rooms set option_id = ''multimodal-logistics'' where code = ''ABCDEF''')$$,
  '42501', null, 'the host cannot change the town once seats exist');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
    'update seats set user_id = ''00000000-0000-0000-0000-00000000000b'', claimed_at = now() where seat_key = ''hauliers''')$$,
  '42501', null, 'players cannot claim seats directly (that is the rooms API, L18)');

-- The same player cannot hold two seats, and a seat holds one player.
update seats set user_id = '00000000-0000-0000-0000-00000000000b', claimed_at = now()
where seat_key = 'hauliers' and room_id = (select id from rooms where code = 'ABCDEF');
select throws_ok(
  $$update seats set user_id = '00000000-0000-0000-0000-00000000000b', claimed_at = now()
    where seat_key = 'freight-customers' and room_id = (select id from rooms where code = 'ABCDEF')$$,
  '23505', null, 'one player cannot hold two seats in a room');

-- Runs and the event log ---------------------------------------------------------------

update rooms set status = 'playing', started_at = now() where code = 'ABCDEF';
insert into runs (id, room_id, option_id, model_version)
select '00000000-0000-0000-0000-0000000000f1', id, option_id, 'rdi-1.0.0' from rooms where code = 'ABCDEF';

select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into runs (option_id, model_version) values (''multimodal-logistics'', ''rdi-1.0.0'')')$$,
  '42501', null, 'players cannot create runs directly (L18)');
select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
  $$insert into run_events (run_id, kind, at_s, seat_key, payload) values
    ('00000000-0000-0000-0000-0000000000f1', 'decision', 12.5, 'hauliers',
     '{"rel": "x", "decider": "hauliers", "showedUp": true, "share": 0.5}')$$),
  1, 'a player logs a decision for their own seat');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
    'insert into run_events (run_id, kind, at_s, seat_key, payload) values
     (''00000000-0000-0000-0000-0000000000f1'', ''decision'', 13, ''technology-providers'',
      ''{"rel": "x", "decider": "technology-providers", "showedUp": false}'')')$$,
  '42501', null, 'a player cannot decide for another seat');
select is(pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
  $$insert into run_events (run_id, kind, at_s, seat_key, payload) values
    ('00000000-0000-0000-0000-0000000000f1', 'decision', 14, 'technology-providers',
     '{"rel": "y", "decider": "technology-providers", "showedUp": false}')$$),
  1, 'the host logs decisions for empty (bot) seats');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into run_events (run_id, kind, at_s, seat_key, payload) values
     (''00000000-0000-0000-0000-0000000000f1'', ''decision'', 15, ''hauliers'',
      ''{"rel": "z", "decider": "hauliers", "showedUp": true}'')')$$,
  '42501', null, 'the host cannot decide for a seat a person holds');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000c',
    'insert into run_events (run_id, kind, at_s, seat_key, payload) values
     (''00000000-0000-0000-0000-0000000000f1'', ''infraction'', 15, ''scania'', ''{"kind": "grass"}'')')$$,
  '42501', null, 'someone outside the room cannot write to its log');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
    'insert into run_events (run_id, kind, at_s, seat_key, payload) values
     (''00000000-0000-0000-0000-0000000000f1'', ''decision'', 16, ''hauliers'',
      ''{"rel": "x", "decider": "hauliers", "showedUp": true, "share": 1.5}'')')$$,
  '23514', null, 'a share outside 0 to 1 is rejected');
select throws_ok($$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b', 'update run_events set at_s = 0')$$,
  '42501', null, 'the event log is append-only');
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
    'insert into run_events (run_id, kind, at_s, seat_key, payload, created_by) values
     (''00000000-0000-0000-0000-0000000000f1'', ''infraction'', 16, ''hauliers'', ''{"kind": "horn"}'',
      ''00000000-0000-0000-0000-00000000000a'')')$$,
  '42501', null, 'a player cannot log an event in someone else''s name');
select is(pg_temp.count_as('00000000-0000-0000-0000-00000000000b', 'select 1 from run_events'),
  2::bigint, 'room members can read their run''s log');
select is(pg_temp.count_as('00000000-0000-0000-0000-00000000000c', 'select 1 from run_events'),
  0::bigint, 'others cannot read the log');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c';
select is(pg_temp.count_as('00000000-0000-0000-0000-00000000000c', 'select 1 from run_events'),
  2::bigint, 'admins can read every log (insights, L22)');

update runs set finished_at = now() where id = '00000000-0000-0000-0000-0000000000f1';
select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000b',
    'insert into run_events (run_id, kind, at_s, seat_key, payload) values
     (''00000000-0000-0000-0000-0000000000f1'', ''infraction'', 99, ''hauliers'', ''{"kind": "horn"}'')')$$,
  '42501', null, 'nothing can be added to a finished run');

-- Scores -------------------------------------------------------------------------------

select throws_ok(
  $$select pg_temp.as_user('00000000-0000-0000-0000-00000000000a',
    'insert into scores (run_id, model_version, rdi, par, par_share, profit_index, planet_index, gap, score)
     values (''00000000-0000-0000-0000-0000000000f1'', ''rdi-1.0.0'', 100, 100, 1, 1, 1, 0, ''{}'')')$$,
  '42501', null, 'players cannot write their own score (L20 scores on the server)');

-- Deleting a user (a delete-on-request, L23) frees their seat and keeps the run.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select is((select user_id from seats where seat_key = 'hauliers'
  and room_id = (select id from rooms where code = 'ABCDEF')), null,
  'deleting a player frees their seat');
select is((select count(*) from run_events where created_by is null), 1::bigint,
  'their logged decisions stay, without their id');

select * from finish();
rollback;
