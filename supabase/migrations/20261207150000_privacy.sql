-- L23: privacy. We keep as little as we can, and players can delete it.
--
--   * A player is a username, a hidden id and their game decisions. No email for
--     guests, no IP addresses in our tables.
--   * delete_my_data(): a player deletes their account. Their name goes from old
--     leaderboard entries, their written reasons are removed, and their decisions stay
--     without anything that points to them (they are still needed for the room's score).
--   * Guests not seen for 180 days are deleted the same way, every week.
-- Notice text: docs/privacy.md.

alter table public.profiles
  add column last_seen_at timestamptz not null default now();

-- The game calls this when a signed-in player opens it.
create function public.i_am_here()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set last_seen_at = now()
  where id = (select auth.uid()) and last_seen_at < now() - interval '1 hour';
$$;

create function private.forget_player(uid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Written reasons are free text and may say who someone is.
  update public.run_events set payload = payload - 'why'
  where created_by = uid and payload ? 'why';

  -- Old runs keep the seat, not the name.
  update public.runs r
  set players = (
    select jsonb_agg(
      case when e.p ->> 'id' = uid::text
        then jsonb_build_object('seat', e.p ->> 'seat', 'nickname', 'Deleted player')
        else e.p
      end
      order by e.n
    )
    from jsonb_array_elements(r.players) with ordinality as e (p, n)
  )
  where r.players @> jsonb_build_array(jsonb_build_object('id', uid));

  -- The rest follows the foreign keys: the profile and hosted rooms go, seats are
  -- freed, and logged events lose their created_by.
  delete from auth.users where id = uid;
end;
$$;

create function public.delete_my_data()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.forget_player(private.me());
end;
$$;

create function private.forget_idle_guests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
  forgotten integer := 0;
begin
  for uid in
    select u.id
    from auth.users u
    join public.profiles p on p.id = u.id
    where u.is_anonymous and p.last_seen_at < now() - interval '180 days'
  loop
    perform private.forget_player(uid);
    forgotten := forgotten + 1;
  end loop;
  return forgotten;
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('forget-idle-guests', '30 3 * * 1', 'select private.forget_idle_guests()');
  end if;
end;
$$;

revoke all on function
  public.i_am_here(), public.delete_my_data(), private.forget_player(uuid),
  private.forget_idle_guests()
from public, anon, authenticated;
grant execute on function public.i_am_here(), public.delete_my_data() to authenticated;
