-- L22: the insights dashboard. Admins only (an admin signs in with email: decision 0004).
--
-- What rooms actually do, across every game: which companies show up, which
-- relationships break, whether fair offers are accepted more, and which strategies
-- people pick. This is the play data Celestine calibrates the model from (C24).

create function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    perform private.fail('not-admin', 'Only admins can see the insights.');
  end if;
end;
$$;

-- Every decision, flattened. The base of the other functions and of the CSV export.
create function public.insights_decisions()
returns table (
  run_id uuid,
  town text,
  model_version text,
  started_at timestamptz,
  at_s numeric,
  seat text,
  rel text,
  showed_up boolean,
  share numeric,
  seconds numeric,
  faded boolean,
  why text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select r.id, r.option_id, r.model_version, r.started_at, e.at_s, e.seat_key,
    e.payload ->> 'rel',
    (e.payload ->> 'showedUp')::boolean,
    (e.payload ->> 'share')::numeric,
    case when jsonb_typeof(e.payload -> 'seconds') = 'number' then (e.payload ->> 'seconds')::numeric end,
    coalesce((e.payload ->> 'faded')::boolean, false),
    e.payload ->> 'why'
  from public.run_events e
  join public.runs r on r.id = e.run_id
  where e.kind = 'decision'
  order by r.started_at, e.id;
end;
$$;

-- No-show rate by company (seat), across all towns.
create function public.insights_by_company()
returns table (seat text, decisions bigint, no_shows bigint, no_show_rate numeric, average_share numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select d.seat, count(*), count(*) filter (where not d.showed_up),
    round(avg(case when d.showed_up then 0 else 1 end), 3),
    round(avg(d.share), 3)
  from public.insights_decisions() d
  group by d.seat
  order by 4 desc, 2 desc;
$$;

-- No-show rate by relationship, within each town.
create function public.insights_by_relationship()
returns table (town text, rel text, seat text, decisions bigint, no_shows bigint, no_show_rate numeric, faded bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select d.town, d.rel, min(d.seat), count(*), count(*) filter (where not d.showed_up),
    round(avg(case when d.showed_up then 0 else 1 end), 3),
    count(*) filter (where d.faded)
  from public.insights_decisions() d
  group by d.town, d.rel
  order by 6 desc, 4 desc;
$$;

-- Fairness against acceptance: offers grouped by Scania's share, in steps of 10%.
-- If greedy offers are refused more, the bars fall to the right.
create function public.insights_fairness()
returns table (share_from numeric, share_to numeric, offers bigint, accepted bigint, acceptance_rate numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select (b / 10.0)::numeric(2, 1), ((b + 1) / 10.0)::numeric(2, 1), count(*), count(*) filter (where d.showed_up),
    round(avg(case when d.showed_up then 1 else 0 end), 3)
  from (
    select x.showed_up, least(floor(x.share * 10), 9)::integer as b
    from public.insights_decisions() x
    where x.share is not null
  ) d
  group by b
  order by b;
$$;

-- Which strategies rooms pick, and how well they do against par.
create function public.insights_strategies()
returns table (town text, runs bigint, finished bigint, scored bigint, average_par_share numeric, best_par_share numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
  select r.option_id, count(*), count(r.finished_at), count(s.run_id),
    round(avg(s.par_share), 3), max(s.par_share)
  from public.runs r
  left join public.scores s on s.run_id = r.id
  group by r.option_id
  order by 2 desc;
end;
$$;

revoke all on function
  private.require_admin(), public.insights_decisions(), public.insights_by_company(),
  public.insights_by_relationship(), public.insights_fairness(), public.insights_strategies()
from public, anon, authenticated;
grant execute on function
  public.insights_decisions(), public.insights_by_company(), public.insights_by_relationship(),
  public.insights_fairness(), public.insights_strategies()
to authenticated;
