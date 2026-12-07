-- L17: players sign in as guests with just a username.
--
-- The game calls supabase.auth.signInAnonymously() with the username in the sign-in
-- metadata. Supabase gives the browser a hidden player id and keeps it signed in; the
-- username is only a label on that id. See docs/decisions/0004-guest-sign-in.md.
--
--   * Usernames are unique, ignoring case: two players cannot both be "Ada".
--   * If the wanted name is taken or not allowed, the new player becomes "Guest XXXX"
--     and can pick another name (the game tells them it was taken).
--   * Admins must sign in with email. A guest account can never be an admin, because
--     anyone holding that browser would hold admin rights.

-- Usernames ----------------------------------------------------------------------------

-- Stored tidy: no spaces at the ends, no double spaces, no control characters.
-- "Spaces" include the Unicode ones (such as the non-breaking space), the same set as
-- \s in JavaScript. src/lib/auth.ts cleans names the same way before sending them.
create function private.tidy_name(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    regexp_replace(raw, '[\s   -     　﻿]+', ' ', 'g'),
    '^ | $', '', 'g'
  );
$$;

alter table public.profiles
  add constraint profiles_nickname_tidy check (
    nickname = private.tidy_name(nickname) and nickname !~ '[[:cntrl:]]'
  );

create unique index profiles_nickname_unique on public.profiles (lower(nickname));

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw text := coalesce(new.raw_user_meta_data ->> 'nickname', '');
  wanted text := private.tidy_name(raw);
  hex text := upper(replace(new.id::text, '-', ''));
  len integer := 4;
begin
  if char_length(wanted) between 1 and 24 and raw !~ '[[:cntrl:]]' then
    begin
      insert into public.profiles (id, nickname) values (new.id, wanted) on conflict do nothing;
      if found then
        return new;
      end if;
    exception when check_violation then
      -- An odd name must never stop someone signing in. Fall through to a guest name.
      null;
    end;
  end if;

  -- The name was missing, not allowed or taken. Use more of the id until it is free.
  loop
    insert into public.profiles (id, nickname)
    values (new.id, 'Guest ' || substr(hex, 1, len))
    on conflict do nothing;
    exit when found;
    len := len + 2;
    if len > 18 then
      raise exception 'could not find a free guest name for %', new.id;
    end if;
  end loop;
  return new;
end;
$$;

-- Admins -------------------------------------------------------------------------------

create function private.admins_use_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin'
    and exists (select 1 from auth.users where id = new.id and is_anonymous) then
    raise exception 'a guest account cannot be an admin: sign in with email first';
  end if;
  return new;
end;
$$;

create trigger admins_use_email
before insert or update of role on public.profiles
for each row execute function private.admins_use_email();

-- Checked again here, so admin rights also need a non-guest account at read time.
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid()) and p.role = 'admin' and not u.is_anonymous
  );
$$;

revoke all on function private.admins_use_email() from public, anon, authenticated;
