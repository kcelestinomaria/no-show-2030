# 0004: Players sign in with just a username (L17)

Status: accepted. Decided on 2026-12-06.

## Decision

Players type a username and play. There is no email and no password. The browser signs in to Supabase as an **anonymous (guest) user**. Supabase gives it a hidden player id and keeps it signed in. The username is a label on that id, and every run and score is saved under the id.

Usernames are **unique, ignoring case**. Two players cannot both be "Ada". If a name is taken, the player is signed in as "Guest XXXX" and is asked to pick another.

Admins (the insights dashboard, L22) **must sign in with email**. A guest account can never be an admin.

## Why

- **No friction for an audience.** A room of 30 people can start within a minute. There are no inboxes to check and no passwords to forget.
- **Less personal data.** We store a username, not an email address, which the privacy plan relies on (L23).
- **The name cannot be the login.** If typing "Ada" signed you in as Ada, anyone could type "Ada" and take over her scores. The hidden id, kept by the browser, is what proves who you are.

## What players should know

- Your name and scores stay with **this browser**. Clearing it, using a private window or switching device makes you a new player.
- Signing out of a guest account cannot be undone. The game should warn before it signs a guest out.

## How it works

- `src/lib/auth.ts`: `playAs(client, name)` signs in the first time and renames after that. `currentPlayer(client)` reads the signed-in player.
- `src/lib/usePlayer.ts`: the React hook, which follows sign-in and sign-out across tabs.
- `src/features/account/UsernameForm.tsx`: the username box. Give it the hook's result. It shows nothing in offline mode, so the games still run without a backend.
- `supabase/migrations/*_auth.sql`: unique usernames, guest names when a name is taken, and the email-only rule for admins. Tested in `supabase/tests/database/auth.test.sql`.

Names are tidied the same way in the browser and in the database: spaces trimmed and squeezed (including Unicode spaces), at most 24 characters, no control characters.

## Settings

- `enable_anonymous_sign_ins` is on in `supabase/config.jsonc`. **Hosted projects need it turned on in the dashboard** (Authentication, then Sign In / Providers, then Allow anonymous sign-ins).
- Guest sign-ins are limited per IP address per hour. A class often shares one school address, so the local limit is 150, raised from 30. **Set the same on hosted projects** (Authentication, then Rate Limits).

## Making someone an admin

They sign in with email (added with L22), then someone with database access runs:

```sql
update public.profiles set role = 'admin' where id = '<their user id>';
```

The database refuses this for a guest account.

## Later

- **Keep your scores across devices.** Supabase can add an email to a guest account and keep the same id, so nothing is lost. This was "optional email link" in the plan. It is left out for now to keep sign-in simple, and can be added without changing the schema.
- **Clean up old guests.** Guest accounts that never come back pile up. Deleting them belongs with the retention rules in L23.
