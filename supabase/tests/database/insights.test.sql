-- L22: the insights dashboard. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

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
  ('00000000-0000-0000-0000-0000000003a0', true, '{"nickname": "Ada"}'),
  ('00000000-0000-0000-0000-0000000003e0', false, '{"nickname": "Teacher"}');
update profiles set role = 'admin' where nickname = 'Teacher';

-- One game with four answers: hauliers show up twice at fair and greedy offers,
-- freight customers refuse a greedy one and accept a fair one.
insert into runs (id, option_id, model_version, finished_at)
values ('00000000-0000-0000-0000-0000000003f1', 'better-freight-utilisation', 'rdi-1.0.0', now());
insert into run_events (run_id, kind, at_s, seat_key, payload) values
  ('00000000-0000-0000-0000-0000000003f1', 'decision', 1, 'hauliers', '{"rel": "a", "decider": "hauliers", "showedUp": true, "share": 0.5}'),
  ('00000000-0000-0000-0000-0000000003f1', 'decision', 2, 'hauliers', '{"rel": "b", "decider": "hauliers", "showedUp": true, "share": 0.85, "why": "worth it"}'),
  ('00000000-0000-0000-0000-0000000003f1', 'decision', 3, 'freight-customers', '{"rel": "c", "decider": "freight-customers", "showedUp": false, "share": 0.9}'),
  ('00000000-0000-0000-0000-0000000003f1', 'decision', 4, 'freight-customers', '{"rel": "d", "decider": "freight-customers", "showedUp": true, "share": 0.5, "faded": true}'),
  ('00000000-0000-0000-0000-0000000003f1', 'infraction', 5, 'scania', '{"kind": "horn"}');

select throws_ok(
  $$select pg_temp.call_as('00000000-0000-0000-0000-0000000003a0', 'select count(*)::text from insights_by_company()')$$,
  'P0001', 'not-admin', 'players cannot see the insights');
select throws_ok(
  $$select pg_temp.call_as('00000000-0000-0000-0000-0000000003a0', 'select count(*)::text from insights_decisions()')$$,
  'P0001', 'not-admin', 'or export the decisions');

select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select count(*)::text from insights_decisions()'), '4',
  'an admin exports every decision, without the fines');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select seat || '' '' || no_show_rate from insights_by_company() limit 1'),
  'freight-customers 0.500', 'no-show rate by company, worst first');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select string_agg(share_from || ''-'' || share_to || '':'' || acceptance_rate, '' '' order by share_from) from insights_fairness()'),
  '0.5-0.6:1.000 0.8-0.9:1.000 0.9-1.0:0.000',
  'acceptance by offered share, in steps of 10%');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select faded::text from insights_by_relationship() where rel = ''d'''), '1',
  'fading old links are counted per relationship');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select town || '' '' || runs || '' '' || finished from insights_strategies()'),
  'better-freight-utilisation 1 1', 'which strategies rooms picked');
select is(pg_temp.call_as('00000000-0000-0000-0000-0000000003e0',
    'select why from insights_decisions() where rel = ''b'''), 'worth it',
  'the export includes written reasons');

select * from finish();
rollback;
