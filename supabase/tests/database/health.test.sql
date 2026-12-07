-- L24: the daily health check. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

-- Run a query as a signed-out visitor, then switch back. pgTAP itself must run as the
-- test runner, so only the query switches role.
create function pg_temp.as_anon(sql text) returns text
language plpgsql as $$
declare
  result text;
begin
  perform set_config('role', 'anon', true);
  execute sql into result;
  perform set_config('role', 'postgres', true);
  return result;
end;
$$;

select is(pg_temp.as_anon('select public.health()'), 'ok',
  'a signed-out caller gets "ok" from the health check');
select throws_ok($$select pg_temp.as_anon('select count(*)::text from public.model_versions')$$,
  '42501', null, 'and still cannot read any table');

select * from finish();
rollback;
