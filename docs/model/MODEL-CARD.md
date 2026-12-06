# RDI model card

Model `rdi-1.0.0`. Code in `src/model/`. Equations in [RDI-spec-v1.md](RDI-spec-v1.md). Sources and their status in [EVIDENCE.md](EVIDENCE.md).

## What it is for

Truck Town asks a room one question: whose future has to show up for Scania's to happen? The RDI turns the room's answers into a comparison of runs: did the relationships that got built create economic value and cut emissions **at the same time**, and how fragile is that result?

It is a structured way to compare choices under uncertainty. It is a game instrument and a thinking tool.

## What it is not

- **Not a forecast.** It does not predict Scania's profit, emissions or market. Say "model-implied".
- **Not in euros or tonnes.** Scores are indices from 0 to 100. Value and emissions are counted in units taken from the content (one per consequence), not measured.
- **Not calibrated yet.** No parameter has been fitted to data about real companies or real players.
- **Not a verdict on a strategy.** The four towns differ in how many events the content marks as "thin", and that drives their scores (see Limits). A lower score for one town is not evidence it is a worse strategy.

## How it works, in one paragraph

Each delivery is a relationship with a company that decides. A company that shows up adds profit and planet value. How much depends on trust (fair offers, fast answers, old partners not dropped carelessly), on how long the relationship is likely to last until 2030, and on whether the events it depends on arrive (a date on a plan is less likely than something already happening). Profit and planet are combined by a geometric mean, so a zero in either gives zero. Driving conduct takes off at most 10%. The result is read against a "par": the best this town allows.

## Inputs

- The strategy's own content (`src/content`): its relationships, who decides, its consequences and their event states. The model and the game read the same content, and a test checks they agree for all four strategies.
- The room's log: who showed up, optionally offered shares and answer times, and conduct events.
- A parameter set (`src/model/params.ts`), each with a range, a tier (A sourced, B derived, C judgement) and a note.

## What the model does to protect itself

| Concern                         | What is done                                                                                                                                                                                          | Where tested                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| A client sends a false log      | Unknown relationships, second answers, out-of-range shares and times, and unknown infractions are ignored. The decider comes from the town, never from the log. The change is reported in `warnings`. | `robustness.test.ts` (7 tests fail if the cleaning is removed) |
| Garbage input                   | 300 random nonsense logs per town: every number finite, score between 0 and 100, conduct never below 0.9.                                                                                             | `robustness.test.ts`                                           |
| The same log, a different score | The score is a pure function of the log, the town and the parameters. Replay gives identical JSON. The answer order does not matter.                                                                  | `model.test.ts`, `robustness.test.ts`                          |
| Hidden judgement                | Every parameter is in one register with a low, a high, a tier and a note. Nothing is hard-coded elsewhere.                                                                                            | `robustness.test.ts`                                           |
| False precision                 | A Monte Carlo band (2,000 draws) gives "median, likely low to high". Draws are seeded and the band is stable to 1.5 points when the draws are quadrupled.                                             | `robustness.test.ts`                                           |
| Which guesses matter            | `tornado` (one parameter at a time) and `importance` (variance-based first-order shares, all parameters varying together).                                                                            | `robustness.test.ts`                                           |
| Conduct overpowering the score  | Capped at 10% in total, by construction and by test.                                                                                                                                                  | `model.test.ts`, `police.test.ts`                              |

## What we measured about its own uncertainty

All of these are tier-C parameters, so the absolute score is uncertain. Measured on a run in which two of every three partners show up, with every parameter drawn from its range (reproduce with `band` and `importance`):

| Strategy                   | Median score | 80% band | Largest variance shares (all tier C)                             |
| -------------------------- | ------------ | -------- | ---------------------------------------------------------------- |
| Better Freight Utilisation | 24           | 17 to 31 | event chance "adjacent" 15%, investment 13%, reference share 10% |
| Multimodal Logistics       | 12           | 8 to 18  | event chance "thin" 39%, investment 11%                          |
| Flexible Freight Demand    | 21           | 15 to 28 | event chance "adjacent" 19%, reference share 10%                 |
| Circular Vehicle Lifecycle | 21           | 14 to 27 | investment 18%, reference share 11%                              |

**The ranking is firmer than the score.** Share of parameter draws in which run A beats run B (`winRate`), the same in all four towns:

| Comparison                                               | A wins |
| -------------------------------------------------------- | ------ |
| Everyone fair vs a third of partners missing             | 100%   |
| One partner missing vs half of partners missing          | 100%   |
| Fair dealer (about 48% share) vs a very greedy one (95%) | 86%    |
| Fair dealer vs a moderately greedy one (70%)             | 69%    |

So "more partners showing up is better" holds under every assumption we allow. "Fairness beats greed" holds in most but not all draws, and only because greed costs trust, which shortens how long a relationship lasts. The model does not claim more than that.

## Limits you should know about

1. **Event states drive the result.** The "thin / adjacent / in motion" labels come from the team (`src/content/events.ts`), and the chances attached to them (25%, 55%, 85%) are tier C. Multimodal Logistics scores about half of the others mainly because the content marks two of its events thin. Changing those labels changes the town scores.
2. **Value units are counts, not measurements.** One unit of value per economic consequence, one of avoided emissions per environmental consequence, shared across the action's relationships. Each action in the content currently has one of each, so every action is worth the same. The model does not yet know that one action is worth more than another.
3. **Reference values are in the denominator.** The scale (`shareRef`, `investment`, `footprint`) sets how big a score looks, not who ranks first. They show up as large variance shares for that reason, and they do not change the order of runs in the same town. They do change the number.
4. **Rebound is extrapolated.** The only source found (Sorrell et al. 2009) is about household energy services in OECD countries and says the direct rebound is generally below 30%. We use 0 to 30% for freight. That is a judgement, not a finding.
   **Sourced numbers do not move the score.** The model scales every score within its own town, so a whole-strategy emissions ratio would cancel out. The EEA/CE Delft figures back the direction of the planet value (rail emits about 18% of an HGV per tonne-km) and are in `src/model/evidence.ts`, but they are not parameters.
5. **No parameter is calibrated.** Calibration needs play data (task C24). Until then every number is a stated assumption.
6. **The room is small and self-selected.** A room is a handful of people playing roles. Their answers show how a group reasons about this system, not how real companies would act.
7. **Time bonus and conduct need the engine.** The shot clock and the police are built and tested but not yet fed by the game, so today's scorecard has neither.

## How to challenge it

- Change any parameter in `params.ts` and re-run: every effect is visible in `scoreRun`'s `relations` detail.
- Run `band`, `tornado`, `importance` and `winRate` on any log.
- Replace the event labels in `events.ts` with your own and compare.
- Read the equations in the spec, then read `src/model/score.ts`. It is under 300 lines.

## Validation status

| Kind                  | Status                                                                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Internal consistency  | Done: tests above.                                                                                                                                                                                                                                                                                  |
| Sensitivity           | Done: tornado, variance-based importance, win rates.                                                                                                                                                                                                                                                |
| Sources               | Done for the outside facts: EEA/CE Delft freight emissions by mode and Eurostat empty running were read in full, and the structural references were confirmed by search (two book editions are flagged as not confirmed). No source sets a model parameter, by design (see EVIDENCE.md, section 3). |
| Face validity         | **Not done.** Needs experts (the Illuminators) to read the equations and the scorecard.                                                                                                                                                                                                             |
| Backtest on analogues | **Not done.** Candidates: servitisation cases such as Rolls-Royce Power-by-the-Hour.                                                                                                                                                                                                                |
| Calibration           | **Not done.** Needs play data.                                                                                                                                                                                                                                                                      |
