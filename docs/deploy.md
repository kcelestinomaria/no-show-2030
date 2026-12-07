# Deploying and running the backend (L24)

How the game reaches players, how changes go live, and what to do when something breaks.

## The pieces

| Piece          | Where                                         | Deployed by                                   |
| -------------- | --------------------------------------------- | --------------------------------------------- |
| The website    | Vercel: the main game, `/play/` and `/admin/` | Vercel, on every push (previews for branches) |
| The database   | Supabase project "noshow", EU                 | `Deploy backend` workflow, on merge to `main` |
| Edge Functions | Same project: `score-run` (L20)               | `Deploy backend` workflow, on merge to `main` |

There is one hosted Supabase project, used by Vercel's previews and by live sessions ([decision 0003](decisions/0003-backend.md)). Pull requests are tested on a throwaway database in CI first.

## Secrets and settings

Nothing secret is in the repository. Each value lives in one place:

| Name                            | What                                | Where it goes                                                  |
| ------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | The project URL (public)            | Vercel environment variables; `.env.local`                     |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The publishable key (public)        | Vercel environment variables; `.env.local`                     |
| `SUPABASE_PROJECT_REF`          | The project's ref (public)          | GitHub: Settings → Secrets and variables → Actions → Variables |
| `SUPABASE_URL`                  | The project URL (public)            | GitHub Actions variable                                        |
| `SUPABASE_PUBLISHABLE_KEY`      | The publishable key                 | GitHub Actions secret                                          |
| `SUPABASE_ACCESS_TOKEN`         | A personal access token for the CLI | GitHub Actions secret, in the `production` environment         |
| `SUPABASE_DB_PASSWORD`          | The database password               | GitHub Actions secret, in the `production` environment         |

The secret (service role) key is never copied anywhere. Supabase gives it to the Edge Function itself.

The workflows skip themselves until `SUPABASE_PROJECT_REF` and `SUPABASE_URL` are set, so CI stays green before then.

Supabase dashboard settings that are not in the repository:

- Authentication → Sign In / Providers: **Allow anonymous sign-ins** on.
- Authentication → Rate Limits: anonymous sign-ins **150 per hour**.
- Authentication → URL Configuration: Site URL is the Vercel address; Redirect URLs include it with `/**`.

## Changing the database

1. `npm run db:new <name>`, write the SQL, and add tests in `supabase/tests/database/`.
2. Open a pull request. CI applies every migration to an empty database and runs the tests.
3. Merge. The `Deploy backend` workflow shows what it will apply, then applies it and deploys the functions. The `production` environment can be set to wait for a reviewer's approval first (GitHub: Settings → Environments → production → Required reviewers).

Never change the hosted database's tables by hand in the dashboard: the next migration would not know about it. If something must be fixed by hand, write the same change as a migration straight after.

If you change `src/model/` or `src/content/`, run `npm run build:score` and commit `supabase/functions/_shared/score.js`, so the server scores with the same model. CI fails until you do.

## Backups

The free plan does not keep backups we can download. Before every public session, and weekly while sessions run:

```
npm run db:backup
```

This writes `backups/schema.sql` and `backups/data-<date>.sql`. It asks for the database password. The folder is ignored by git, because it holds play data. Keep the files on one team laptop, not in a shared drive, and delete them when the project ends.

To restore into an empty project: apply the migrations (`npx supabase db push --remote`), then run the data file in the SQL editor.

## Monitoring

- **Backend health** (GitHub Actions, daily): calls the database. If it fails, GitHub emails the repository's owners. It also stops the free plan pausing the project for inactivity. GitHub turns off scheduled workflows after 60 days without commits, so re-enable it in the Actions tab if the repository goes quiet.
- **Supabase dashboard → Reports**: requests, database size, Realtime connections. Check it after a session, against the free plan's limits.
- **Supabase dashboard → Logs**: errors from the database, sign-in and the `score-run` function.

## Before a public session

1. The day before: open the Supabase dashboard. If the project is paused, restore it.
2. `npm run db:backup`.
3. Play one room end to end on the Vercel site, from two devices.
4. Check the Backend health workflow's last run is green.

## When something breaks

| Symptom                                     | First thing to check                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| "Guest sign-in is turned off"               | Anonymous sign-ins in the Supabase dashboard.                                     |
| "Too many players joined from this network" | The anonymous sign-in rate limit. Raise it for the session.                       |
| Scores do not appear                        | Logs → Edge Functions → `score-run`. Was it deployed? Did the run finish?         |
| Nothing connects                            | Is the project paused? Are the Vercel environment variables set, and redeployed?  |
| A bad migration went live                   | Write a migration that undoes it, merge it. For data loss, restore from a backup. |
