# Truck Town

A small driving game made from the No-Show 2030 system map. It lives at **`/play/`**.

Each strategy is a town. The buildings are the companies on the map, and the roads are their relationships. You drive a truck and deliver boxes. Each box is a new or changed relationship from the strategy.

## Two ways to play

| Mode                 | For                      | What happens                                                                                                                                                |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **▶ Play**           | Anyone, even small kids  | Drive, grab each box, drop it off. Every delivery builds a road. At the end you see the real system map you built.                                          |
| **👥 Who shows up?** | A room, as our provotype | The audience hold company cards. At each drop-off the truck stops and that company decides: show up or no-show. A no-show leaves a broken road.             |
| **🌐 Rooms**         | A room, each on a screen | A host makes a room and people join with a 6-character code and take a seat. The host drives; each company answers on its own screen. Empty seats are bots. |

## How to play

1. **Drive:** arrow keys (or W A S D), or hold your finger or mouse where you want to go.
2. **Grab the box** at the glowing building.
3. **Drop it off** by following the yellow arrow.

Collect ⭐ on the way. Stay on the road: the grass is slow. Press **Space** or the 📯 button to honk, and the cars ahead pull aside. **P** or ⏸ pauses.

**Music and sounds** are made in the browser (no audio files). A happy tune plays while you drive, quieter while a company decides, and faster in the last 30 seconds of a round. The 🔊 button turns all of it off, and remembers. A room that reaches 60% of the best its town allows gets a fanfare and falling confetti.

## Who shows up? (for a room)

1. Choose **👥 Who shows up?** and pick a future.
2. Press **🖨 Role cards** and print them. Give each company card to someone in the room. A Scania guest gets the Scania card and drives. Experts get the 💡 Illuminator card.
3. Press **▶ Start**. At each stop, ask the company holding that card:
   - **✅ Show up** (press `Y`) or **🚫 No-show** (press `N`)
   - Type their reason in one sentence, or skip.
   - If the new relationship replaces an old one, ask whether they **🍂 let the old way fade** or **🔒 keep it**.
   - **Scania makes an offer first** (a slider: how much of the gain Scania keeps; ⚖️ marks a fair split, and a face shows how the offer will land). Fair offers build trust and greedy ones cost it. The company can also **🔁 counter** (`C`). Tick **🤖 Bots answer for the companies** to let bots answer; a bot counters a greedy offer and you can take it or walk away.
   - A **⏱ round clock** runs while you drive (3:45 to 7:30, by town size). It waits for 20 seconds while a company decides; after that it runs again. Quick answers build trust.
   - Press **📺** to open the big screen for the room on a projector.
   - The **🚓 police** fine grass driving, bumps and horn spam. Two fines close together bring a patrol: stop for 2 seconds to take the ticket. Fines take at most 10% off the score.
4. At the end you see **the town the room built**, a **score** (profit and planet together, with awards): green and orange roads showed up, red broken roads did not, pale roads faded.
5. Press **⬇ Download (CSV)** before closing the page. It is the record of every answer.

## Rooms (each on a screen)

1. **🌐 Rooms** → pick a username → **＋ New room** → pick a future. Show the room code. The host sits in **🏭 Scania** and drives.
2. Others open `/play/`, press **🌐 Rooms**, and join with the code (or `/play/#join=CODE`). Each takes a company seat. Seats are the roles in that strategy: 4, 6, 6 or 8.
3. The host presses **▶ Start**.
4. Company screens follow the truck and answer when Scania makes them an offer. People without a seat watch the big screen at `/play/#present=CODE`.

**The backend.** Rooms use Luke's rooms API (`src/lib/rooms.ts`), live channel (`src/lib/live.ts`), username sign-in and server scoring (`src/lib/scores.ts`). The host's screen runs the game and sends it to the others: the truck 4 times a second, a snapshot when something changes, the clock every second. The other screens move the traffic themselves in between. Answers go into the event log: the driver's screen writes Scania's and the bots', each company writes its own. At the end the server scores the run and the leaderboard ranks it.

Without Supabase (no `.env.local`), `rooms/local.ts` and `rooms/localLive.ts` give the same interfaces in one browser, so rooms still work between windows, and the leaderboard is kept in that browser.

**Playtests.** The results screen has a **📋 Playtest sheet** with the run sheet's numbers filled in. `npm run playtest:sim` runs a scripted driver through every town to check the round clock before people play.

The run sheet, demo script and playtest sheet are in [docs/truck-town/RUN-SHEET.md](../../../docs/truck-town/RUN-SHEET.md).

## Run it

```bash
npm install
npm run dev
```

Then open **http://localhost:5173/play/**.

## The code

Everything is in `src/features/play/`.

| File               | What it does                                                            |
| ------------------ | ----------------------------------------------------------------------- |
| `town.ts`          | Turns a strategy into a town: buildings, roads, deliveries, stars       |
| `world.ts`         | Road geometry: lanes, and is a point on the road or the grass           |
| `traffic.ts`       | Cars: lanes, following (Intelligent Driver Model), rush hour, honk      |
| `engine.ts`        | The game rules: driving, grass, clock, pause, deliveries, answers       |
| `tuning.ts`        | Every number a playtest might change                                    |
| `draw.ts`          | Draws the town on a canvas                                              |
| `Drive.tsx`        | The driving screen and its HUD                                          |
| `Negotiation.tsx`  | The offer, counter and answer panel                                     |
| `PlayApp.tsx`      | The screens and links (`#join=`, `#present=`)                           |
| `Room.tsx`         | Who shows up?: setup, role cards, results                               |
| `Lobby.tsx`        | Rooms: list, join by code, seats                                        |
| `CompanyView.tsx`  | A company's own screen in a room                                        |
| `Presenter.tsx`    | The big screen                                                          |
| `LiveTown.tsx`     | The live town on other screens                                          |
| `live.ts`          | What screens send each other while a room plays                         |
| `rooms/`           | Which backend (`backend.ts`), its local stand-ins, players, leaderboard |
| `liveGame.ts`      | The driving screen's link to a room, and the watching screens' side     |
| `playtest.ts`      | The playtest sheet, filled in from a round                              |
| `autopilot.ts`     | A scripted driver, to check the round clock (`npm run playtest:sim`)    |
| `sfx.ts`           | Sounds and music, made in the browser (no audio files)                  |
| `Celebrate.tsx`    | The win confetti                                                        |
| `police.ts`        | Fines and the patrol car (pure rules)                                   |
| `rules.ts`         | Round clock                                                             |
| `Scorecard.tsx`    | The room's score from the model in `src/model/`                         |
| `ScoreVisuals.tsx` | Gauge, par chart, radar and counter on the scorecard                    |
| `*.test.ts(x)`     | Tests                                                                   |

The town uses the same content as the main game (`src/content/`), so a change there shows up here too.
