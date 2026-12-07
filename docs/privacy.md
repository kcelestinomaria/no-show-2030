# Privacy (L23)

What Truck Town collects, why, how long we keep it, and how a player deletes it. The short notice players see is at the end.

## What we collect

| Data                                                        | Why                                             | Where                                 |
| ----------------------------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| A username the player picks                                 | To show who is in a room and on the leaderboard | `profiles`                            |
| A random player id                                          | To keep a guest signed in on their browser      | Supabase Auth                         |
| Game decisions: show up or not, the share offered, the time | To score the room, and for our research (L22)   | `run_events`                          |
| A written reason, if the player types one                   | Research: why companies show up or not          | `run_events` (removed if they delete) |
| Driving fines (grass, bumps, horn, speeding)                | Part of the score                               | `run_events`                          |
| Rooms, seats and scores                                     | To run games and leaderboards                   | `rooms`, `seats`, `runs`, `scores`    |
| Email address, for admins only                              | To sign in to the insights dashboard (L22)      | Supabase Auth                         |

We do not ask for real names, ages or contact details. We do not store IP addresses in our tables. Supabase keeps its own short-lived logs for security and running the service.

All of it is stored by Supabase in the EU ([decision 0003](decisions/0003-backend.md)).

## How long we keep it

| What                         | How long                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------- |
| A guest account              | Until the player deletes it, or 180 days after they were last seen            |
| A room's lobby               | 2 hours without activity                                                      |
| A finished or abandoned room | 30 days                                                                       |
| Runs, decisions and scores   | Kept for research and leaderboards, with nothing pointing to a deleted player |

The database does this itself: `private.clean_up_rooms()` every 15 minutes and `private.forget_idle_guests()` every Monday.

## Deleting your data

Players press **Delete my data** next to their username. This calls `delete_my_data()`, which:

1. removes their written reasons from every decision they made,
2. replaces their name with "Deleted player" in old runs and on the leaderboard,
3. deletes their account and username,
4. keeps their decisions without their id, because the room's score depends on them.

A request by email (for example from someone who has lost their browser, and so their account) is handled by an admin finding the player by username and running `select private.forget_player('<their id>');` in the Supabase SQL editor.

## The notice players see

Shown under the username box before someone plays:

> We save your username and your choices in the game, for our research. No email, no real name. You can delete them at any time.

For a public session, the facilitator also says this at the start, and the run sheet should include it.
