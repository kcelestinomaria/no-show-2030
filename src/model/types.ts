// The Relational Decoupling Index (RDI): the shared contract.
// Luke stores a RunLog, Nuh draws a Score. Both are plain JSON, no classes or functions.
// Spec: docs/model/RDI-spec-v1.md

export const MODEL_VERSION = 'rdi-1.0.0';

/** thin = a date on a plan, adjacent = partly under way, in-motion = happening. */
export type EventState = 'thin' | 'adjacent' | 'in-motion';

/** The kinds of driving conduct the police look for. */
export type InfractionKind = 'grass' | 'collision' | 'horn' | 'speeding';

export interface Infraction {
  kind: InfractionKind;
  /** Seconds since the round started. */
  at: number;
}

/** One answer at one delivery. This is the unit the database stores. */
export interface DecisionRecord {
  /** The map link id (Mission.id). */
  rel: string;
  /** The seat that decided. */
  decider: string;
  /** Scania's offered share of the surplus, 0 to 1. Leave out in the plain room mode: the model uses 0.5. */
  share?: number;
  /** Did the company show up? */
  showedUp: boolean;
  /** Seconds from the offer to the answer. Leave out when there was no shot clock. */
  seconds?: number;
  /** Did the company let the old relationship fade? Only for changed relationships. */
  faded?: boolean;
  /** Free text, never scored. */
  why?: string;
}

/** Everything the score needs. Replaying the same log gives the same score. */
export interface RunLog {
  optionId: string;
  decisions: DecisionRecord[];
  infractions: Infraction[];
  /** Round clock. Leave out for a run with no clock. */
  clock?: { allowedS: number; usedS: number };
}

export type Tier = 'A' | 'B' | 'C';

/** A parameter with a range and where it came from. */
export interface Param {
  value: number;
  low: number;
  high: number;
  /** A: sourced from public data. B: derived from a source. C: team judgement. */
  tier: Tier;
  note: string;
}

export type ParamSet = Record<string, Param>;

/** Parameter values only: what scoreRun takes. */
export type ParamValues = Record<string, number>;

/** One relationship (one delivery), as the model sees it. */
export interface Relation {
  id: string;
  from: string;
  to: string;
  label: string;
  decider: string;
  kind: 'new' | 'changed';
  /** The actions that produce this relationship. */
  actionIds: string[];
  /** Economic surplus if it holds (index units). */
  value: number;
  /** Emissions avoided if it holds (index units). */
  avoided: number;
  /** One list of events per economic consequence. The consequence needs all of its events. */
  econ: { label: string; state: EventState }[][];
  /** The same for environmental consequences. */
  env: { label: string; state: EventState }[][];
  /** The old relationship it replaces, if any. */
  replacesId?: string;
}

/** What the model knows about one strategy. Built from content, never stored. */
export interface Context {
  optionId: string;
  relations: Relation[];
  actions: { id: string; relationIds: string[] }[];
}

/** The score of one relationship. Shown on hover, never up front. */
export interface RelationScore {
  id: string;
  decider: string;
  showedUp: boolean;
  share: number;
  fairShare: number;
  /** share minus fair share. Positive means Scania asked for more than fair. */
  gap: number;
  /** Chance a company says yes to this offer, from the bargaining rule. */
  acceptChance: number;
  trust: number;
  /** Discounted survival, 0 to 1. */
  lasts: number;
  /** Chance the events it depends on arrive. */
  phiEcon: number;
  phiEnv: number;
  profit: number;
  planet: number;
}

export interface Score {
  modelVersion: string;
  /** 0 to 100. */
  rdi: number;
  /** The best this town allows, with the same event chances. 0 to 100. */
  par: number;
  /** rdi / par, 0 to 1. The leaderboard ranks on this. */
  parShare: number;
  /** Profit and planet indices, 0 to 1 before the geometric mean. */
  profitIndex: number;
  planetIndex: number;
  /** profitIndex minus planetIndex. The scorecard leads with this. */
  gap: number;
  /** 0.9 to 1. */
  conduct: number;
  /** Points added for time left, 0 to 3. */
  timeBonus: number;
  relations: RelationScore[];
  /** The partner whose no-show would cost the most. */
  keystone: { actorId: string; drop: number; share: number } | null;
  awards: Award[];
  /** What the model changed or ignored in the log. Empty for a clean log. */
  warnings: string[];
}

export type AwardId = 'fair-dealer' | 'hard-bargainer' | 'clean-driver' | 'ghost-of-2030';

export interface Award {
  id: AwardId;
  /** The seat that earned it, or 'room' for the whole room. */
  to: string;
  detail: string;
}
