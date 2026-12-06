# Truck Town

A small driving game made from the No-Show 2030 system map. It lives at **`/play/`**.

Each strategy is a town. The buildings are the companies on the map, and the roads are their relationships. You drive a truck and deliver boxes. Each box is a new or changed relationship from the strategy.

## Two ways to play

| Mode                 | For                      | What happens                                                                                                                                    |
| -------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **▶ Play**           | Anyone, even small kids  | Drive, grab each box, drop it off. Every delivery builds a road. At the end you see the real system map you built.                              |
| **👥 Who shows up?** | A room, as our provotype | The audience hold company cards. At each drop-off the truck stops and that company decides: show up or no-show. A no-show leaves a broken road. |

## How to play

1. **Drive:** arrow keys (or W A S D), or hold your finger or mouse where you want to go.
2. **Grab the box** at the glowing building.
3. **Drop it off** by following the yellow arrow.

Collect ⭐ on the way. Press **Space** or the 📯 button to honk.

**Music and sounds** are made in the browser (no audio files). A happy tune plays while you drive, quieter while a company decides, and faster in the last 30 seconds of a round. The 🔊 button turns all of it off, and remembers. A room that reaches 60% of the best its town allows gets a fanfare and falling confetti.

## Who shows up? (for a room)

1. Choose **👥 Who shows up?** and pick a future.
2. Press **🖨 Role cards** and print them. Give each company card to someone in the room. A Scania guest gets the Scania card and drives. Experts get the 💡 Illuminator card.
3. Press **▶ Start**. At each stop, ask the company holding that card:
   - **✅ Show up** (press `Y`) or **🚫 No-show** (press `N`)
   - Type their reason in one sentence, or skip.
   - If the new relationship replaces an old one, ask whether they **🍂 let the old way fade** or **🔒 keep it**.
   - **Scania makes an offer first** (a slider: how much of the gain Scania keeps). Fair offers build trust and greedy ones cost it. Tick **🤖 Bots answer for the companies** to let bots answer; a bot counters a greedy offer and you can take it or walk away.
   - A **⏱ round clock** runs while you drive (3:45 to 7:30, by town size) and stops while a company decides. Quick answers (about 20 seconds) build trust.
   - The **🚓 police** fine grass driving, bumps and horn spam. Two fines close together bring a patrol: stop for 2 seconds to take the ticket. Fines take at most 10% off the score.
4. At the end you see **the town the room built**, a **score** (profit and planet together, with awards): green and orange roads showed up, red broken roads did not, pale roads faded.
5. Press **⬇ Download (CSV)** before closing the page. It is the record of every answer.

The presentation plan is in the team's run sheet.

## Run it

```bash
npm install
npm run dev
```

Then open **http://localhost:5173/play/**.

## The code

Everything is in `src/features/play/`.

| File            | What it does                                                      |
| --------------- | ----------------------------------------------------------------- |
| `town.ts`       | Turns a strategy into a town: buildings, roads, deliveries, stars |
| `engine.ts`     | The game rules: driving, pickups, deliveries, show up / no-show   |
| `draw.ts`       | Draws the town on a canvas                                        |
| `Drive.tsx`     | The driving screen and the decision panel                         |
| `PlayApp.tsx`   | The start, town and end screens                                   |
| `Room.tsx`      | Who shows up?: setup, role cards, results                         |
| `sfx.ts`        | Sounds and music, made in the browser (no audio files)            |
| `Celebrate.tsx` | The win confetti                                                  |
| `police.ts`     | Fines and the patrol car (pure rules)                             |
| `rules.ts`      | Round clock, and is a point on a road or on the grass             |
| `Scorecard.tsx` | The room's score from the model in `src/model/`                   |
| `play.test.tsx` | Tests                                                             |

The town uses the same content as the main game (`src/content/`), so a change there shows up here too.
