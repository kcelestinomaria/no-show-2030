-- L18: the rooms API. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Call the API as a signed-in player (or as anon when uid is null) and return the result
-- as text, so one helper fits every function.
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

create function pg_temp.room(host_name text) returns uuid
language sql as $$
  select r.id from public.rooms r join public.profiles p on p.id = r.host_id
  where p.nickname = host_name order by r.created_at desc, r.id limit 1
$$;

create function pg_temp.seat_of(in_room uuid, player text) returns text
language sql as $$
  select s.seat_key from public.seats s join public.profiles p on p.id = s.user_id
  where s.room_id = in_room and p.nickname = player
$$;

-- Ada hosts, Bo and Cy join, Di looks around.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a0', '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-0000000000b0', '{"nickname": "Bo"}'),
  ('00000000-0000-0000-0000-0000000000c0', '{"nickname": "Cy"}'),
  ('00000000-0000-0000-0000-0000000000d0', '{"nickname": "Di"}');

-- Create ---------------------------------------------------------------------------------

select throws_ok(
  $$select pg_temp.call_as(null, 'select code from create_room(''better-freight-utilisation'')')$$,
  '42501', null, 'signed-out visitors cannot open a room');
select matches(
  pg_temp.call_as('00000000-0000-0000-0000-0000000000a0',
    'select code from create_room(''better-freight-utilisation'')'),
  '^[A-HJ-NP-Z2-9]{6}$', 'a new room gets a six-character code without look-alikes');
select is((select status::text from rooms where id = pg_temp.room('Ada')), 'open',
  'a new room is open');
select is((select count(*) from seats where room_id = pg_temp.room('Ada')), 4::bigint,
  'and has its town''s 4 seats, all empty');
select throws_ok(
  $$select pg_temp.call_as('00000000-0000-0000-0000-0000000000a0', 'select code from create_room(''atlantis'')')$$,
  'P0001', 'unknown-town', 'a room needs a real town');

select pg_temp.do_as('00000000-0000-0000-0000-0000000000d0',
  'select code from create_room(''multimodal-logistics'')');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000d0',
  'select code from create_room(''multimodal-logistics'')');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000d0',
  'select code from create_room(''multimodal-logistics'')');
select throws_ok(
  $$select pg_temp.call_as('00000000-0000-0000-0000-0000000000d0', 'select code from create_room(''multimodal-logistics'')')$$,
  'P0001', 'too-many-rooms', 'one player hosts at most 3 rooms at a time');

-- Seats ----------------------------------------------------------------------------------

select is(
  pg_temp.call_as('00000000-0000-0000-0000-0000000000b0',
    format('select seat_key from claim_seat(%L, ''hauliers'')', pg_temp.room('Ada'))),
  'hauliers', 'a player claims an empty seat');
select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000c0', 'select seat_key from claim_seat(''%s'', ''hauliers'')')$$, pg_temp.room('Ada')),
  'P0001', 'seat-taken', 'two players cannot hold the same seat');
select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000c0', 'select seat_key from claim_seat(''%s'', ''pilots'')')$$, pg_temp.room('Ada')),
  'P0001', 'unknown-seat', 'a seat must be one of the town''s');
select throws_ok(
  $$select pg_temp.call_as('00000000-0000-0000-0000-0000000000c0', 'select seat_key from claim_seat(''00000000-0000-0000-0000-000000000999'', ''scania'')')$$,
  'P0001', 'not-found', 'a room that does not exist says so');

select pg_temp.do_as('00000000-0000-0000-0000-0000000000b0',
  format('select seat_key from claim_seat(%L, ''freight-customers'')', pg_temp.room('Ada')));
select is(pg_temp.seat_of(pg_temp.room('Ada'), 'Bo'), 'freight-customers',
  'claiming another seat moves the player');
select is((select user_id from seats where room_id = pg_temp.room('Ada') and seat_key = 'hauliers'),
  null, 'and frees the seat they left');

select pg_temp.do_as('00000000-0000-0000-0000-0000000000b0',
  format('select seat_key from claim_seat(%L, ''scania'')', pg_temp.room('Di')));
select is(pg_temp.seat_of(pg_temp.room('Ada'), 'Bo'), null,
  'joining another open room frees the seat in the first');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000b0',
  format('select seat_key from claim_seat(%L, ''hauliers'')', pg_temp.room('Ada')));

select pg_temp.do_as('00000000-0000-0000-0000-0000000000c0',
  format('select seat_key from claim_seat(%L, ''technology-providers'')', pg_temp.room('Ada')));
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000000c0',
    format('select ''left'' from leave_seat(%L)', pg_temp.room('Ada'))), 'left',
  'a player can leave their seat');
select is(pg_temp.seat_of(pg_temp.room('Ada'), 'Cy'), null, 'and the seat is empty again');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000c0',
  format('select seat_key from claim_seat(%L, ''technology-providers'')', pg_temp.room('Ada')));

-- Start ----------------------------------------------------------------------------------

select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000b0', 'select id from start_room(''%s'')')$$, pg_temp.room('Ada')),
  'P0001', 'not-host', 'only the host starts the room');
select is(
  pg_temp.call_as('00000000-0000-0000-0000-0000000000a0',
    format('select model_version from start_room(%L, 300)', pg_temp.room('Ada'))),
  'rdi-1.0.0', 'starting creates the run, with the current model version');
select is((select status::text from rooms where id = pg_temp.room('Ada')), 'playing',
  'the room is now playing');
select is((select clock_allowed_s from runs where room_id = pg_temp.room('Ada')), 300,
  'with the round clock the game asked for');
select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000a0', 'select id from start_room(''%s'')')$$, pg_temp.room('Ada')),
  'P0001', 'not-open', 'a room starts once');
select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000d0', 'select seat_key from claim_seat(''%s'', ''freight-customers'')')$$, pg_temp.room('Ada')),
  'P0001', 'not-open', 'nobody new sits down once the game has started');

-- Reconnect ------------------------------------------------------------------------------

select is(
  pg_temp.call_as('00000000-0000-0000-0000-0000000000b0',
    format('select seat_key from claim_seat(%L, ''hauliers'')', pg_temp.room('Ada'))),
  'hauliers', 'a player who reloads gets their seat back during the game');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000000b0', 'select id::text from my_room()'),
  pg_temp.room('Ada')::text, 'my_room finds the room a player sits in');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000000a0', 'select id::text from my_room()'),
  pg_temp.room('Ada')::text, 'and the room a host runs');

update rooms set last_active_at = now() - interval '1 hour' where id = pg_temp.room('Ada');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000d0', format('select touch_room(%L)::text', pg_temp.room('Ada')));
select ok((select last_active_at < now() - interval '59 minutes' from rooms where id = pg_temp.room('Ada')),
  'someone outside the room cannot keep it alive');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000c0', format('select touch_room(%L)::text', pg_temp.room('Ada')));
select ok((select last_active_at > now() - interval '1 minute' from rooms where id = pg_temp.room('Ada')),
  'a member keeps the room alive');

-- End ------------------------------------------------------------------------------------

select throws_ok(
  format($$select pg_temp.call_as('00000000-0000-0000-0000-0000000000b0', 'select end_room(''%s'')::text')$$, pg_temp.room('Ada')),
  'P0001', 'not-host', 'only the host ends the room');
select pg_temp.do_as('00000000-0000-0000-0000-0000000000a0', format('select end_room(%L, 250)::text', pg_temp.room('Ada')));
select is((select status::text from rooms where id = pg_temp.room('Ada')), 'finished',
  'ending a game finishes the room');
select ok((select finished_at is not null and clock_used_s = 250 from runs where room_id = pg_temp.room('Ada')),
  'and the run, ready to score (L20)');

-- Clean-up -------------------------------------------------------------------------------

-- Di has three open lobbies. One goes quiet for 3 hours.
update rooms set last_active_at = now() - interval '3 hours'
where id = (select id from rooms where host_id = '00000000-0000-0000-0000-0000000000d0' order by id limit 1);
update rooms set status = 'playing', started_at = now(), last_active_at = now() - interval '7 hours'
where id = (select id from rooms where host_id = '00000000-0000-0000-0000-0000000000d0' and status = 'open'
            and last_active_at > now() - interval '1 hour' order by id limit 1);
select private.clean_up_rooms();
select is((select count(*) from rooms where host_id = '00000000-0000-0000-0000-0000000000d0'
  and status = 'open'), 1::bigint, 'a lobby idle for 2 hours is deleted');
select is((select count(*) from rooms where host_id = '00000000-0000-0000-0000-0000000000d0'
  and status = 'closed'), 1::bigint, 'a game idle for 6 hours is closed');
select is((select count(*) from rooms where id = pg_temp.room('Ada')), 1::bigint,
  'a finished room stays for 30 days');

select * from finish();
rollback;
