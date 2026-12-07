-- L23: deleting a player, and forgetting idle guests. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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

insert into auth.users (id, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000002a0', true, '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-0000000002b0', true, '{"nickname": "Bo"}'),
  ('00000000-0000-0000-0000-0000000002c0', true, '{"nickname": "Old Guest"}'),
  ('00000000-0000-0000-0000-0000000002d0', false, '{"nickname": "Old Admin"}');

-- Ada hosts, Bo plays hauliers and explains a decision.
select pg_temp.do_as('00000000-0000-0000-0000-0000000002a0',
  'select id::text from create_room(''better-freight-utilisation'')');
create temp table game as select id from rooms;
grant select on game to authenticated;
select pg_temp.do_as('00000000-0000-0000-0000-0000000002b0',
  format('select seat_key from claim_seat(%L, ''hauliers'')', (select id from game)));
select pg_temp.do_as('00000000-0000-0000-0000-0000000002a0',
  format('select seat_key from claim_seat(%L, ''scania'')', (select id from game)));
select pg_temp.do_as('00000000-0000-0000-0000-0000000002a0',
  format('select id::text from start_room(%L)', (select id from game)));
create temp table played as select id from runs;
grant select on played to authenticated;
select pg_temp.do_as('00000000-0000-0000-0000-0000000002b0', format(
  $$insert into run_events (run_id, kind, at_s, seat_key, payload) values (%L, 'decision', 10, 'hauliers',
    '{"rel": "x", "decider": "hauliers", "showedUp": true, "why": "I am Bo from Volvo"}') returning 'ok'$$,
  (select id from played)));

select throws_ok($$select pg_temp.call_as(null, 'select delete_my_data()::text')$$,
  '42501', null, 'signed-out visitors cannot delete anything');

select pg_temp.do_as('00000000-0000-0000-0000-0000000002b0', 'select delete_my_data()::text');

select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-0000000002b0'),
  0::bigint, 'delete_my_data deletes the account');
select is((select count(*) from profiles where nickname = 'Bo'), 0::bigint, 'and the username');
select is((select count(*) from run_events where created_by is null and payload ->> 'rel' = 'x'),
  1::bigint, 'their decision stays for the room''s score, without their id');
select is((select payload ? 'why' from run_events where payload ->> 'rel' = 'x'), false,
  'and without their written reason');
select is((select players -> 1 from runs where id = (select id from played)),
  '{"seat": "hauliers", "nickname": "Deleted player"}'::jsonb,
  'old runs keep the seat but not the name');
select is((select players -> 0 ->> 'nickname' from runs where id = (select id from played)),
  'Ada', 'other players'' names stay');

-- Retention: guests not seen for 180 days are forgotten. Email accounts are not.
update profiles set last_seen_at = now() - interval '200 days'
where nickname in ('Old Guest', 'Old Admin');
select is(private.forget_idle_guests(), 1, 'one idle guest is forgotten');
select is((select count(*) from profiles where nickname = 'Old Admin'), 1::bigint,
  'an email account is kept');

select pg_temp.do_as('00000000-0000-0000-0000-0000000002a0', 'select i_am_here()::text');
update profiles set last_seen_at = now() - interval '2 hours' where nickname = 'Ada';
select pg_temp.do_as('00000000-0000-0000-0000-0000000002a0', 'select i_am_here()::text');
select ok((select last_seen_at > now() - interval '1 minute' from profiles where nickname = 'Ada'),
  'opening the game marks a player as seen');

select * from finish();
rollback;
