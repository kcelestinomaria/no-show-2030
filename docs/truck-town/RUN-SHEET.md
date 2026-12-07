# Truck Town: run sheet, demo script and playtests (N24)

For whoever runs a session of **Who shows up?**: the team, or a guest facilitator. The game lives at `/play/`.

## 1. Pick a format

| Format            | When                                   | What you need                                            |
| ----------------- | -------------------------------------- | -------------------------------------------------------- |
| **👥 One screen** | A room with one laptop and a projector | Printed role cards, one keyboard                         |
| **🌐 Rooms**      | Everyone has a phone or laptop         | One device per seat, plus a projector for the big screen |

**Rooms need the backend.** With Supabase set up (`.env.local`, see the main README), rooms work across devices: players sign in with a username, and every answer goes into the event log that the server scores. Without it, rooms still work between windows of **one browser on one computer**, which is enough for a demo. Room codes have six characters (`ABC234`).

## 2. Before the session (10 minutes)

- [ ] Open `/play/` on the laptop that will drive. Check the sound (🔊 in the corner).
- [ ] Pick the town. Seats and clock per town:

  | Town                       | Seats | Deliveries | Clock |
  | -------------------------- | ----- | ---------- | ----- |
  | Better Freight Utilisation | 4     | 9          | 3:45  |
  | Multimodal Logistics       | 6     | 15         | 6:15  |
  | Flexible Freight Demand    | 6     | 12         | 5:00  |
  | Circular Vehicle Lifecycle | 8     | 18         | 7:30  |

- [ ] **One screen:** press 🖨 Role cards and print them. One card per company, one for the Scania driver, one 💡 Illuminator card.
- [ ] **Rooms:** press 🌐 Rooms, pick a username, ＋ New room, pick the town. Put the **room code** on the projector. Open the 📺 big screen (`/play/#present=CODE`) on the projector.
- [ ] **The host drives.** Whoever opens the room sits in Scania's seat, so open it on the laptop with the keyboard. Players take the company seats; empty seats are 🤖 bots.

## 3. Running it (about 30 minutes)

| Time   | What happens                                                                                                                                                                  | Say                                                                                                |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 0:00   | Hand out cards or seats. Everyone reads their **secret aim** and keeps it to themselves.                                                                                      | "Each of you is a company Scania needs. Your card says what you secretly want."                    |
| 0:03   | Explain the one rule.                                                                                                                                                         | "Scania drives and makes offers. At each stop, the company decides: show up, counter, or no-show." |
| 0:05   | **Start.** The round clock runs while Scania drives.                                                                                                                          |                                                                                                    |
| during | At each stop Scania sets the slider (how much of the gain Scania keeps). The face shows how it will land. The company answers in 20 seconds; after that the clock runs again. | "Twenty seconds. Then it costs the whole room time."                                               |
| during | **P** (or ⏸) pauses everything. Use it when the 💡 Illuminator stops the game once.                                                                                           | "Illuminator: what cost is nobody seeing?"                                                         |
| ~0:12  | Round ends: all stops made, or time is up.                                                                                                                                    |                                                                                                    |
| 0:13   | **Scorecard.** Read the top line out loud first (profit against planet), then the number.                                                                                     | "Who carried the cost of each no-show?"                                                            |
| 0:18   | Discussion with the question on screen: _Whose future has to show up for Scania's to happen?_                                                                                 |                                                                                                    |
| 0:28   | **⬇ Download (CSV)** before closing anything. In a playtest, open **📋 Playtest sheet** too (section 5).                                                                      |                                                                                                    |

**Keys for the driver:** arrows or WASD drive · Space honks (cars ahead pull aside) · P pauses · Y / N / C answer for a company at the keyboard.

**If something goes wrong:**

- The clock feels too tight → pause and carry on. Note it on the playtest sheet (section 5).
- A company's device dropped out → the driver presses **Answer here instead** and asks them out loud.
- The page was reloaded mid-round → the round starts again on the driver's screen. A company's screen picks the game up again by itself.

## 4. Demo script (5 minutes, for the presentation)

1. **(0:00)** One sentence: "Scania can't sell its way to 2030. It needs other companies to show up. This is a game about whether they do."
2. **(0:20)** Open the 📺 big screen on the projector and the lobby on the laptop. Two volunteers take seats on their phones; empty seats are bots.
3. **(0:45)** Drive to the first stop. Make a **greedy** offer (90%). The face turns 😠. The bot counters or refuses. Walk away: a red broken road appears. "That is a no-show."
4. **(1:45)** Next stop: a **fair** offer near ⚖️. The face is 😊. The volunteer shows up on their phone; a green road appears and a car drives on it.
5. **(2:45)** Honk at a car to show the traffic pull aside. Drive on the grass once to show the slowdown and the police.
6. **(3:30)** Skip to the scorecard (or use a finished run). Point at the gauge first: "Profit is 30 points ahead of planet." Then the number, the "best possible" mark, and the shape.
7. **(4:30)** Close: "The model reads the game. Every offer and no-show here is data that tunes it."

## 5. Playtests (three sessions)

**Goal:** a first-time room completes about **75%** of deliveries before the clock runs out.

**The game fills in the numbers.** At the end of each round, open **📋 Playtest sheet** on the results screen: stops made, time left, fines, the slowest stop and the longest answer are already there. Type what felt wrong, then press **⧉ Copy the row** and paste it into the table below. **⬇ Every playtest in this browser (CSV)** gives all of them as a spreadsheet.

For each playtest, one row:

| #   | Date | Town | Players | Bots | Stops made / total | %   | Time left | Fines | Who got stuck where | What felt wrong |
| --- | ---- | ---- | ------- | ---- | ------------------ | --- | --------- | ----- | ------------------- | --------------- |
| 1   |      |      |         |      |                    |     |           |       |                     |                 |
| 2   |      |      |         |      |                    |     |           |       |                     |                 |
| 3   |      |      |         |      |                    |     |           |       |                     |                 |

Watch for: players who don't know where to go, offers made without looking at the face, companies running out the shot clock, cars that block the truck too long.

### Before the playtests: the simulated drive

`npm run playtest:sim` plays every town with a scripted driver on the real engine (same physics, traffic and clock) and prints how many stops it makes. **It is not a playtest:** the script never takes a wrong turn and never hesitates over an offer, so people will be slower. It only checks that the clock is not plainly wrong before people spend time on it.

What it said on 7 December 2026 (clock: 25 seconds per delivery, 20-second shot clock):

- **Driving is not the squeeze.** A first-time driver (80% speed, 2.5 s looking around at each stop) finishes every town with 40 to 50% of the clock left, if companies answer within about 35 seconds.
- **Talking is.** The clock stops only for the first 20 seconds of each answer. A first-time room drops to about **75% at 45 seconds per answer**, and about 55% at 60 seconds.
- **So:** if people finish everything with lots of time left, they are answering fast; lower `clock.perDelivery`. If they fall short, look at the "longest answer" on the playtest sheet before you add clock: long talks are the likely cause.

## 6. Tuning: what to change

Every number is in [`src/features/play/tuning.ts`](../../src/features/play/tuning.ts). Change one at a time between playtests.

| Symptom                            | Change                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| Under 60% of stops made            | `clock.perDelivery` up (25 → 30)                                                |
| Over 90% made with time to spare   | `clock.perDelivery` down (25 → 20)                                              |
| Negotiations drag the round        | `clock.shotClockS` down (it comes from the model's `shotClockS`; ask Celestine) |
| Traffic blocks the truck too often | `traffic.perRoad` down, or `honk.asideS` up                                     |
| The town feels empty               | `traffic.perRoad` up, `traffic.quiet` up                                        |
| Grass is a shortcut                | `truck.grassSpeed` down                                                         |
| Honk does nothing visible          | `honk.range` up, `honk.delayS` down                                             |
