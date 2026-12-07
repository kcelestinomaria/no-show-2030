-- L17: guest sign-in with a username. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

create function pg_temp.check_as(uid uuid, sql text) returns boolean
language plpgsql as $$
declare
  ok boolean;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute sql into ok;
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  return ok;
end;
$$;

create function pg_temp.name_of(uid uuid) returns text
language sql as $$ select nickname from public.profiles where id = uid $$;

-- Guests sign in anonymously; the username comes in the sign-in metadata.
insert into auth.users (id, is_anonymous, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', true, '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-0000000000a2', true, '{"nickname": "  ada "}'),
  ('00000000-0000-0000-0000-0000000000a3', true, '{"nickname": "  Bo    Lee "}'),
  ('44444444-0000-0000-0000-0000000000a4', true, '{"nickname": "abcdefghijklmnopqrstuvwxy"}'),
  ('55555555-0000-0000-0000-0000000000a5', true, '{"nickname": "Bell\u0007here"}'),
  ('66666666-0000-0000-0000-0000000000a6', true, '{"nickname": "\u00a0Cy\u2003"}');

select is(pg_temp.name_of('00000000-0000-0000-0000-0000000000a1'), 'Ada',
  'a guest gets the username they asked for');
select is(pg_temp.name_of('00000000-0000-0000-0000-0000000000a2'), 'Guest 0000',
  'a taken username, in any case, gives a guest name instead of failing the sign-in');
select is(pg_temp.name_of('00000000-0000-0000-0000-0000000000a3'), 'Bo Lee',
  'spaces are trimmed and squeezed');
select is(pg_temp.name_of('44444444-0000-0000-0000-0000000000a4'), 'Guest 4444',
  'a name longer than 24 characters gives a guest name');
select is(pg_temp.name_of('55555555-0000-0000-0000-0000000000a5'), 'Guest 5555',
  'a name with control characters gives a guest name');

select is(pg_temp.name_of('66666666-0000-0000-0000-0000000000a6'), 'Cy',
  'unusual spaces, such as a non-breaking space, are trimmed too');

-- a2 already holds "Guest 0000", so the next guest whose id starts 0000 takes more of it.
insert into auth.users (id, is_anonymous) values ('00000000-0000-0000-0000-0000000000b1', true);
select is(pg_temp.name_of('00000000-0000-0000-0000-0000000000b1'), 'Guest 000000',
  'guest names never clash: a longer piece of the id is used');

-- Renaming ------------------------------------------------------------------------------

select throws_ok(
  $$update profiles set nickname = 'ADA' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23505', null, 'a player cannot rename themselves to a taken name in another case');
select throws_ok(
  $$update profiles set nickname = ' Bo' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a stored name has no spaces at the ends');
select throws_ok(
  $$update profiles set nickname = E'Bo\u00a0' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a stored name has no unusual spaces at the ends');
select throws_ok(
  $$update profiles set nickname = 'Bo  Lee' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '23514', null, 'a stored name has no double spaces');
select lives_ok(
  $$update profiles set nickname = 'Ada' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'keeping your own name is not a clash');

-- Admins --------------------------------------------------------------------------------

select throws_ok(
  $$update profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'a guest account cannot be an admin: sign in with email first',
  'a guest account cannot be made an admin');

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', '{"nickname": "Teacher"}');
update profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e1';
select is(pg_temp.check_as('00000000-0000-0000-0000-0000000000e1', 'select private.is_admin()'),
  true, 'an admin who signed in with email has admin rights');

-- Belt and braces: even if an admin row ended up on a guest account, it grants nothing.
update auth.users set is_anonymous = true where id = '00000000-0000-0000-0000-0000000000e1';
select is(pg_temp.check_as('00000000-0000-0000-0000-0000000000e1', 'select private.is_admin()'),
  false, 'an admin row on a guest account grants no admin rights');

select * from finish();
rollback;
