# Rooms API (L18)

For the lobby screens (N16) and the clock (N20). Everything is in `src/lib/rooms.ts`, and the rules live in the database (`supabase/migrations/*_rooms_api.sql`).

## Pick an implementation

```ts
import { getSupabase } from '../../lib/supabase';
import { createMemoryStore, memoryRooms, supabaseRooms } from '../../lib/rooms';

const client = getSupabase();
const rooms = client
  ? supabaseRooms(client) // the real backend
  : memoryRooms(createMemoryStore(), { id: 'me', nickname: 'Me' }); // offline, same rules
```

`memoryRooms` follows the same rules as the database and saves nothing. Use it to build screens without a backend. To try a lobby with two players, give two `memoryRooms` the same store.

Players need a username first: see `usePlayer()` and `UsernameForm` (L17, [decision 0004](decisions/0004-guest-sign-in.md)).

## The calls

| Call                            | Who    | What it does                                                                                            |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `createRoom(town)`              | Anyone | Opens a room with a 6-character code and the town's empty seats. The caller is the host. Max 3 at once. |
| `listOpenRooms()`               | Anyone | Rooms still in their lobby, newest first.                                                               |
| `findRoom(code)`                | Anyone | Join by code. Forgives lower case, spaces and dashes.                                                   |
| `getRoom(id)`                   | Anyone | One room with its seats and who sits where.                                                             |
| `claimSeat(id, seat)`           | Anyone | Takes an empty seat, or moves there. Also frees your seat in any other lobby.                           |
| `leaveSeat(id)`                 | Seated | Gives up your seat. During a game a bot takes over.                                                     |
| `startRoom(id, clockAllowedS?)` | Host   | Starts the game and returns `{ runId }` for the event log. Seats are fixed from now on.                 |
| `endRoom(id, clockUsedS?)`      | Host   | Finishes a game (it is scored later, L20), or closes a lobby.                                           |
| `myRoom()`                      | Anyone | The room you host or sit in. Call it on load to put a player back after a reload.                       |
| `claimSeat(id, yourSeat)` again | Seated | Reconnect: works during the game too.                                                                   |
| `keepAlive(id)`                 | Member | Call about once a minute while the room is on screen.                                                   |
| `watchRoom(id, onChange)`       | Anyone | Calls `onChange(room)` now and on every change, `null` once the room is gone. Returns a stop function.  |

A room's `seats` are in order: position 0 is always `scania`, the driver. An empty seat has `playerId: null` and is played by a bot. If Scania's seat is empty, the host drives.

## Errors

Every call throws a `RoomError` with a `code` to switch on and a `message` to show:

`signed-out`, `unknown-town`, `too-many-rooms`, `not-found`, `unknown-seat`, `seat-taken`, `not-open`, `not-host`, `failed` (network or anything else).

`seat-taken` is normal in a busy lobby: two people tapped the same seat and the other was first. Show the message and let them pick again.

## Clean-up

Lobbies idle for 2 hours are deleted. Games idle for 6 hours are closed. Ended rooms are deleted after 30 days, but their runs and scores stay. `keepAlive` is what counts as activity, along with claiming seats and starting.

## After the game: score and leaderboard (L20, L21)

In `src/lib/scores.ts`:

- `requestScore(client, runId)`: after `endRoom`, any player in the room calls this. The server scores the stored log with the model and saves it. Calling it again returns the same score. Errors: `not-finished`, `old-model`, `not-found`, `signed-out`, `failed`.
- `getScore(client, runId)`: the saved score, or `null`.
- `leaderboard(client, { town?, roomId?, limit? })`: the best runs by par share. With `town`, ranked within that town. With `roomId`, one room's history. Each entry has the room code and who played which seat, which stay after the room is cleaned up.
