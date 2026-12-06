# Methodology paper: outline (C25)

Working title: **Who shows up? A relational index for decoupling growth from emissions, and a room game to test it.**

Status: outline only. Every section lists what already exists in the repo, so writing is mostly assembly. Claims that need a source or play data are marked **[needs]**.

## Contribution, in one sentence

A scoring method (the Relational Decoupling Index, RDI) that judges a company's strategy by whether the relationships it needs actually show up, and a facilitated game (Truck Town, "Who shows up?") that produces the data to score. Say "novel" only after a prior-art search (see IP-PLAN.md).

## 1. Introduction

- Problem: growth and emissions are meant to decouple, and strategies fail not on technology but because partners do not show up. Frame with Haberl et al. (2020): relative decoupling is common, long-term absolute decoupling is rare.
- Question the game asks: whose future has to show up for Scania's to happen?
- What the paper adds and what it does not claim (not a forecast, not euros).
- Source: `docs/model/EVIDENCE.md`, section 2.

## 2. Background

- Servitisation and its financial risk (Vandermerwe and Rada 1988; Neely 2008, the service paradox).
- Relational view and embeddedness (Dyer and Singh 1998; Granovetter 1985); structural holes and dependency (Burt 1992; Williamson 1985).
- Bargaining (Nash 1950; Rubinstein 1982), trust (Mayer, Davis and Schoorman 1995), cooperation sustained by the future (Axelrod 1984).
- Why a geometric mean for "both at once" (UNDP 2010 on the HDI).

## 3. The method

- Contract: `RunLog` in, `Score` out (spec section 1).
- Equations: negotiation, trust, duration, events, score, par, keystone (spec section 2). Reproduce them with symbols, not code.
- Worked example: one town, one run, per-relationship detail from `scoreRun().relations`.
- Source: `docs/model/RDI-spec-v1.md`, `src/model/`.

## 4. The game as instrument

- Roles, offer slider, company answer, shot clock (ability), round clock, police (conduct, capped at 10%), win rule (rdi above 0 and parShare at least 0.6).
- Why bots exist (empty seats) and what they assume (`botAnswer`: say yes at 50% share or more).
- The secret aim on each company card (profit, planet or stability, from `objectiveFor`) and why it matters: it makes the room argue, not just agree.
- Source: `src/features/play/README.md`.

## 5. Uncertainty and robustness

- Assumptions register with tiers A, B, C; all parameters are tier C today.
- Monte Carlo band, tornado, variance-based importance, win rates (model card tables).
- Finding to report: the ranking is firmer than the score (more partners showing up wins in 100% of draws; fairness beats greed in 69% to 86%).
- Input cleaning and tests: the model resists false logs.
- Source: `docs/model/MODEL-CARD.md`.

## 6. Evidence

- Outside facts used for context: EEA and CE Delft freight emissions by mode (rail about 18% of an HGV per tonne-km), Eurostat empty running (20% in 2020), Scania's published targets.
- Why none of them is a model parameter (scores are scaled per town, so a whole-strategy ratio cancels out).
- Source: `docs/model/EVIDENCE.md`, `src/model/evidence.ts`.

## 7. Limits

- Event states drive town scores; the labels are team judgement.
- Value units are counts, not measurements.
- Rebound is extrapolated from household studies.
- Rooms are small and self-selected.
- Time bonus and conduct need the engine feed.
- Source: model card, "Limits you should know about".

## 8. Validation plan **[needs]**

- Face validity: the Illuminators read the equations and the scorecard.
- Backtest on analogues, for example Rolls-Royce Power-by-the-Hour.
- Calibration from play sessions (C24): fit `alpha`, `steepness`, trust weights; move event chances up a tier by asking experts to place the 23 events.
- Report what rooms did against what bots did.

## 9. Discussion and conclusion

- What the room learns that the number does not.
- Where the method generalises (other firms, other systems maps) and where it does not.

## Authors and contributions

See IP-PLAN.md, section 2. Fill in only what each person confirms they did.

## Figures and tables to prepare

1. System map for one town.
2. Score pipeline (log to score).
3. Scorecard screenshot with per-relationship hover.
4. Band and tornado for one town.
5. Win-rate table.
6. Sources table (Read, Confirmed by search, Not confirmed).

## Open questions for the team

- Venue: a design or serious-games venue, a decoupling venue, or both as two short papers?
- Which strategy is the worked example?
- Do we publish the parameter values, or only the structure and ranges (see IP-PLAN.md)?
