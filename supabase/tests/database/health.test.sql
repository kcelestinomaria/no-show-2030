-- L24: the daily health check. Run with `npm run db:test` (pgTAP).
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

set local role anon;
select is(public.health(), 'ok', 'a signed-out caller gets "ok" from the health check');
select throws_ok('select count(*) from public.model_versions', '42501', null,
  'and still cannot read any table');
reset role;

select * from finish();
rollback;
