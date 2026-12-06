# Relational Decoupling Index (RDI): specification v1

Model version: `rdi-1.0.0`. Code: `src/model/`. Task C17.

The RDI scores one run of Truck Town on one question: did Scania create economic value **and** cut emissions, through relationships that actually showed up and are likely to last? It is an **index (0 to 100), not a forecast** and not euros (decision 0001). Say "model-implied", never "predicts Scania's profit".

## 1. The contract (what Luke stores, what Nuh draws)

Both are plain JSON. Types are in `src/model/types.ts`.

**`RunLog`** (the event log, one per run)

| Field         | Meaning                                                                                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `optionId`    | The strategy (town).                                                                                                                                                          |
| `decisions[]` | One per delivery: `rel`, `decider`, `showedUp`, and optionally `share` (Scania's offered share, 0 to 1), `seconds` (offer to answer), `faded` (let the old link fade), `why`. |
| `infractions` | `{ kind: grass / collision / horn / speeding, at }`.                                                                                                                          |
| `clock`       | `{ allowedS, usedS }`, optional.                                                                                                                                              |

A delivery that is missing from `decisions` was not made (the clock ran out). It scores nothing and is not counted as a no-show.

**`Score`** (what the scorecard receives): `rdi`, `par`, `parShare`, `profitIndex`, `planetIndex`, `gap` (profit minus planet, the scorecard leads with this), `conduct`, `timeBonus`, `relations[]` (per-delivery detail for hover), `keystone`, `awards[]`, `modelVersion`.

**Use it:**

```ts
import { buildContext, scoreRun } from './model';
const ctx = buildContext(option); // from the game's own content
const score = scoreRun(ctx, runLog); // pure: same log, same score
```

`scoreRun` is pure and deterministic. Luke runs it on the server (L20) and stores `modelVersion` with the result.

## 2. Equations

Each delivery _i_ is a new or changed relationship with a company that decides.

**Step 1: negotiation** (asymmetric Nash bargaining, Nash 1950)

- Fair share `s* = dS + alpha * (1 - dS - dP)`, gap `g = s - s*`.
- Partner's minimum `r = dP + markup * (1 - T)`.
- `P(accept) = logistic(k * ((1 - s) - r))`. Bots say yes at 50% or more.

**Step 2: trust** (Mayer, Davis & Schoorman 1995): `T = (Ability + Benevolence + Integrity) / 3`

- Ability: 1 inside the shot clock, falling to 0 at twice the clock.
- Benevolence: `1 - |g| / maxGap`, clamped to 0 to 1.
- Integrity: `1 - fadePenalty` if a changed relationship let the old partner fade, else 1.

**Step 3: how long it lasts and whether it happens**

- `sigma = T ^ exponent` per year; `M = sum_{k=1..H} (delta * sigma)^k`, divided by its maximum, so M is 0 to 1.
- `phi = product of event chances`: thin 0.25, adjacent 0.55, in motion 0.85. Economic and environmental consequences have their own events (`phiEcon`, `phiEnv`).

**Step 4: the score**

- Profit `P = sum(s * V * M * phiEcon) - investment`. Planet `S = sum(E * M * phiEnv * (1 - rebound)) - footprint`. Only deliveries where the company showed up count.
- `V` and `E` come from the town's own content: one unit per economic or environmental consequence of the action, shared across its relationships.
- Investment and footprint are a fraction of what an action is expected to be worth, paid when any of its relationships is built.
- `P^ = P / Pref`, `S^ = S / Sref`, both clamped to 0 to 1. `Pref` and `Sref` are the full promise: every event certain, everyone in at the reference share, trust full.
- `RDI = 100 * sqrt(P^ * S^) * C + time bonus`, clamped to 0 to 100.
- **Conduct** `C = 1 - min(0.10, sum of weights)`. Never more than 10%.
- **Time bonus**: up to 3 points, scaled by the share of the round clock left. Only when the score is above 0.

The geometric mean is the "both at once" rule: zero profit or zero planet gives zero.

**Par** is the same score for the best reachable run: everyone shows up at the fair share, trust full, with the real event chances. `parShare = rdi / par` is what the leaderboard ranks on, so towns of different sizes compare.

**Keystone**: remove each deciding partner in turn (all its answers become no-shows) and recompute. The biggest drop is reported with its share of the score.

**Awards** (from the log): Clean Driver (no infractions), Ghost of 2030 (most no-shows), Fair Dealer (smallest mean gap), Hard Bargainer (highest share that was accepted). Fair Dealer and Hard Bargainer need `share` in the log.

## 3. Assumptions register

All numbers are in `src/model/params.ts` with a low, a high, a tier and a note. **Almost all are tier C (team judgement)**, which is why every score has a band.

- `band(ctx, log)` draws every parameter from its range 2,000 times: "62, likely 55 to 69".
- `tornado(ctx, log)` lists the parameters that move the score most, each with its tier.

Moving parameters from C to A or B needs play data (C24); see EVIDENCE.md section 4.

**Input cleaning.** `scoreRun` first cleans the log (`src/model/input.ts`): unknown relationships, second answers, out-of-range shares and times, and unknown infractions are ignored; the decider comes from the town. What it changed is returned in `Score.warnings`.

**More uncertainty tools** (`src/model/sensitivity.ts`): `importance` (variance-based first-order shares) and `winRate` (how often run A beats run B across the parameter ranges). See the [model card](MODEL-CARD.md) for what they show and the [evidence register](EVIDENCE.md) for sources.

## 4. What the score is not

- Not a forecast, and not euros.
- Event chances (0.25, 0.55, 0.85) are tier C. They are the biggest drivers: in all four towns the top of the tornado is an event chance.
- Even a perfect run scores well under 100, because many events in the content are only "thin". That is the point: it reads "how much of the promise is realised". Use `parShare` to compare rooms.
- Value units are counts of consequences, not measurements.

## 5. Tests (C23)

`src/model/model.test.ts`, run for all four towns: the score stays in 0 to 100; zero when nobody shows up; the best run beats runs with no-shows and has `parShare` of 1; a replay gives the same JSON; answering faster never lowers the score; a fully greedy share scores below a fair one; conduct never takes more than 10%; a keystone exists; lower event chances never raise the score; the band and tornado are ordered and repeatable. Police rules are in `src/features/play/police.test.ts`.

## 6. Hand-offs

| To   | What                                                                                                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Luke | Store `RunLog` as JSON with `modelVersion`. Call `scoreRun` on the server (L20).                                                                                                                             |
| Nuh  | Draw `Score`. Feed `createPolice().step(frame)` from `engine.ts` each tick (see `police.ts`). Emit `DecisionRecord`s with `share` and `seconds` from the negotiation panel. Use `botAnswer` for empty seats. |

## 7. Not done yet

- C18 (sources): done for the outside facts and structural references (see [EVIDENCE.md](EVIDENCE.md)). No source sets a parameter, so all parameters stay tier C until C24.
- C20 (secret aims): on the printable role cards.
- C24 (calibration, expert panel) needs play data and the team.
- C25 (paper, IP): outlines in [PAPER-OUTLINE.md](PAPER-OUTLINE.md) and [IP-PLAN.md](IP-PLAN.md).
