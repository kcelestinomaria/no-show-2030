-- L24: a health check that touches the database.
--
-- A scheduled GitHub workflow calls this once a day (.github/workflows/backend-health.yml).
-- If it fails, GitHub emails the repository's owners. Calling it also counts as use, so
-- the free plan does not pause the project between sessions. Signed-out callers may run
-- it: it reveals nothing but "ok".
create function public.health()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (select 1 from public.model_versions) then 'ok' else 'empty' end;
$$;

revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;
