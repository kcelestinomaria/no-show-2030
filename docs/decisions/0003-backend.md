# 0003: Backend for rooms, accounts and scores (L15)

Status: accepted. Decided on 2026-12-06.

## Decision

Truck Town's backend is **Supabase**, hosted in an **EU region**. It gives us Postgres, sign-in and live sync from one service, and the whole setup lives in this repository under `supabase/`.

## Why

- **One service covers the must-haves.** Rooms and seats (L18) need a database that can claim a seat atomically. Guest and email sign-in (L17) need auth. Live play (L19) needs presence and broadcast. Supabase has all three, so there is one account, one set of keys and one dashboard.
- **Postgres fits the data.** Runs, seats and scores are relational, and the insights dashboard (L22) is SQL over the event log. Row-level security lets the browser talk to the database directly while each player can only change their own rows.
- **Everything is code.** Schema changes are SQL migrations in `supabase/migrations/`, checked in CI from an empty database. Anyone can rebuild the backend from the repository.
- **It runs locally.** `npm run db:start` starts the whole stack in Docker, so development and tests need no hosted project and no shared keys.
- **EU hosting** keeps play data inside the EU, which the privacy plan relies on (L23).

## Alternatives

- **Firebase.** Strong realtime, but a document database: the seat cap, leaderboards and insights would be harder to express and to keep consistent. Data rules would live in a separate rules language instead of SQL.
- **Vercel with Neon.** A good Postgres, but no sign-in or live sync. We would add two more services and write the realtime server ourselves.

## Environments

| Environment | Where                                    | Used for                                           |
| ----------- | ---------------------------------------- | -------------------------------------------------- |
| Local       | Docker, `npm run db:start`               | Development and tests                              |
| CI          | A throwaway Supabase on GitHub's servers | Every pull request: migrations and access rules    |
| Hosted      | One Supabase project ("noshow")          | Vercel previews, playtests and live sessions (L24) |

Updated on 2026-12-07: one hosted project instead of a preview and a production project. The free plan allows two active projects per person, and the team's accounts already use them. Changes are tested in CI before they reach the hosted project, which covers most of what a separate preview project was for. See [deploy.md](../deploy.md).

The app reads two public values, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, from `.env.local` (see `.env.example`). Without them it runs offline, as before. The secret key never goes in a `VITE_` variable, because Vite builds those into the public JavaScript; it is only used server-side and in deployment secrets.

## Trade-offs

- **We depend on one vendor.** The data is plain Postgres and the migrations are plain SQL, so moving away is work but not a rewrite. Sign-in and realtime would need replacing.
- **Local development needs Docker.**
- **The free plan has limits.** Check the current terms before the first public session: whether inactive projects are paused, how many projects are allowed, and the realtime connection limits for a 30-player room (L23).

## How to set it up

1. Install Docker, and make sure your user can run it (`docker info` works without `sudo`).
2. `npm run db:start`. The first start downloads the images and takes a few minutes.
3. `npm run db:env`, then copy the API URL and the publishable key into `.env.local`.
4. `npm run dev`. The Studio (database browser) is at `http://127.0.0.1:54323`.

To change the schema: `npm run db:new <name>`, write the SQL, then `npm run db:reset`, `npm run db:lint` and `npm run db:test`. Access rules are tested in `supabase/tests/database/`. `npm run db:stop` stops the stack.
