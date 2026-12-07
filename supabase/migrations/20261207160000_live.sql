-- L19: who may use a room's live channel (Supabase Realtime, topic "live:<room id>").
--
--   * Any signed-in screen may watch, so a presenter screen can show a room live.
--   * Only the room's host and seated players may send (moves, offers, answers, the
--     clock) or show up in its presence list.
-- The client joins with { private: true }, which makes Realtime check these policies.
-- The game's record is still the event log (run_events), with its own rules.

create function private.room_of_topic(topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when topic ~ '^live:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then substr(topic, 6)::uuid
  end;
$$;

grant execute on function private.room_of_topic(text) to authenticated;

-- realtime.messages is created by the Realtime service, so it exists on Supabase but
-- not on a bare Postgres.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $policy$
      create policy "Signed-in players can watch a room live"
      on realtime.messages for select to authenticated
      using (private.room_of_topic((select realtime.topic())) is not null)
    $policy$;
    execute $policy$
      create policy "Room members can send on their room's channel"
      on realtime.messages for insert to authenticated
      with check (private.is_in_room(private.room_of_topic((select realtime.topic()))))
    $policy$;
  end if;
end;
$$;
