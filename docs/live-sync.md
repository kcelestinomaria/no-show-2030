# Live sync during a game (L19)

For the engine and the clock (Nuh: N17, N19, N20) and the presenter screen. The code is `src/lib/live.ts`. The rooms and seats are in [rooms-api.md](rooms-api.md).

## Join the room's channel

```ts
import { joinLive, createLiveBus, memoryLive } from '../../lib/live';

const options = { roomId, hostId: room.hostId, me: { id, nickname, seat } };
const live = client ? joinLive(client, options) : memoryLive(createLiveBus(), options);
// ...
live.close(); // when the game screen closes
```

A watcher (the presenter screen) joins with `seat: null`. It receives everything and sends nothing.

## What goes over it

| Message                                         | Sent by                  | Notes                                                                        |
| ----------------------------------------------- | ------------------------ | ---------------------------------------------------------------------------- |
| `live.sendTruck({ x, y, heading })`             | The driver (Scania seat) | Call it every frame: it sends at most 4 a second. Interpolate on receipt.    |
| `{ type: 'offer', rel, decider, share? }`       | The driver, at a stop    | The deciding seat's screen shows the offer.                                  |
| `{ type: 'answer', rel, decider, showedUp, … }` | The deciding seat        | Also call `logDecision(...)`: the log, not the message, is what gets scored. |
| `{ type: 'clock', remainingS, running }`        | The host only            | Use `hostClock(live, allowedS)` on the host. Others just show what arrives.  |
| `{ type: 'state', state }`                      | The host only            | A snapshot for a screen that joined late. Reply to `sync` with it.           |
| `{ type: 'sync' }`                              | Anyone joining           | Sent automatically on joining. The host answers with `state`.                |

Listen with `live.on('offer', (m) => ...)`. Each message arrives with `from` (the sender's player id) and `sentAt`. Clock and state messages from anyone but the host are dropped.

`live.online()` and `live.onPresence(...)` list who has the game open, with their seat.

## Saving the game

The live channel is for showing things. What counts is the event log:

- `logDecision(client, runId, atS, decision)`: from the deciding seat's screen. For a bot seat, the host's screen logs it.
- `logInfraction(client, runId, atS, kind)`: fines, from the driver's screen. If Scania is a bot, the host's screen logs them.
- When the host ends the room, `requestScore(client, runId)` scores the log on the server ([rooms-api.md](rooms-api.md)).

The database checks every entry: a player can only log for their own seat, and nothing can be added after the game ends.

## Limits

Supabase's free plan limits how many messages it passes per second across the project. With 4 truck updates a second, a few rooms of 8 stay within it. Raise `truckHz` only for a single room on a paid plan.

## Who may use a channel

Room members (the host and seated players) may send on `live:<room id>`. Any signed-in screen may watch. The database enforces this (`supabase/migrations/*_live.sql`).
