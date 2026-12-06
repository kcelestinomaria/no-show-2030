import type { EventState, Param, ParamSet, ParamValues } from './types';

// The assumptions register. Every number the score uses is here, with a range and a tier.
// A: sourced from public data. B: derived from a source. C: team judgement.
// Almost everything starts at C. Task C18 moves numbers up to A or B as we source them.

const c = (value: number, low: number, high: number, note: string): Param => ({
  value,
  low,
  high,
  tier: 'C',
  note,
});

export const PARAMS = {
  // Bargaining
  dScania: c(
    0.15,
    0.05,
    0.3,
    'Share of the surplus Scania keeps if the deal fails (its fallback).',
  ),
  dPartner: c(0.2, 0.05, 0.4, 'Share a partner keeps if the deal fails (its fallback).'),
  alpha: c(0.5, 0.3, 0.7, "Scania's bargaining power when we know nothing else about the partner."),
  steepness: c(8, 4, 14, 'How sharply a partner turns from yes to no around its minimum.'),
  distrustMarkup: c(0.15, 0.05, 0.3, 'How much more a fully distrusting partner asks for.'),
  plainShare: c(0.5, 0.4, 0.6, 'Scania share assumed when a run has no offers (plain room mode).'),
  maxGap: c(0.5, 0.3, 0.7, 'Gap between offer and fair share that counts as fully unfair.'),

  // Trust (Mayer, Davis & Schoorman 1995)
  shotClockS: c(20, 15, 30, 'Seconds to answer an offer. Slower answers lower ability.'),
  fadePenalty: c(0.3, 0.1, 0.5, 'Integrity lost when an old partner is dropped.'),
  trustStart: c(0.6, 0.4, 0.8, 'Trust before anything has happened (used for the accept rule).'),

  // How long a relationship lasts
  survivalExponent: c(1, 0.5, 2, 'Survival per year = trust to this power.'),
  discount: c(0.95, 0.9, 0.98, 'Yearly discount on later years.'),
  horizonYears: c(4, 3, 5, 'Years from the game to 2030.'),

  // Event chances (a thin plan, a partly-built thing, a thing already happening)
  pThin: c(0.25, 0.1, 0.4, 'Chance an event that is only a date on a plan arrives.'),
  pAdjacent: c(0.55, 0.4, 0.7, 'Chance an event that is partly under way arrives.'),
  pInMotion: c(0.85, 0.75, 0.95, 'Chance an event that is already happening carries on.'),

  // Score references
  shareRef: c(0.6, 0.5, 0.7, 'Scania share used for the best-possible reference run.'),
  investment: c(0.15, 0.05, 0.3, 'Cost of one action, as a fraction of its relationships value.'),
  rebound: c(
    0.15,
    0,
    0.3,
    'Share of avoided emissions eaten by cheaper transport inviting more freight.',
  ),
  footprint: c(
    0.05,
    0,
    0.15,
    'New emissions from building an action, as a fraction of its benefit.',
  ),

  // Conduct (capped at 10% in total)
  conductCap: c(0.1, 0.05, 0.1, 'The most conduct can take off the score.'),
  wGrass: c(0.002, 0.001, 0.005, 'Score fraction lost per second-event on the grass.'),
  wCollision: c(0.015, 0.01, 0.03, 'Score fraction lost per collision.'),
  wHorn: c(0.005, 0.002, 0.01, 'Score fraction lost per spammed honk.'),
  wSpeeding: c(0.005, 0.002, 0.01, 'Score fraction lost per speeding.'),

  // Time
  timeBonusMax: c(3, 0, 5, 'Most points added for time left on the round clock.'),
} as const satisfies ParamSet;

export type ParamName = keyof typeof PARAMS;

/** Plain values, for scoreRun. */
export const DEFAULTS: ParamValues = Object.fromEntries(
  Object.entries(PARAMS).map(([k, p]) => [k, p.value]),
);

export function tierOf(name: string): Param['tier'] {
  return (PARAMS as ParamSet)[name]?.tier ?? 'C';
}

export function eventChance(state: EventState, p: ParamValues): number {
  return state === 'thin' ? p.pThin : state === 'adjacent' ? p.pAdjacent : p.pInMotion;
}

/** Each parameter at its low or high end, for sensitivity runs. */
export function atEnd(name: ParamName, end: 'low' | 'high'): ParamValues {
  return { ...DEFAULTS, [name]: PARAMS[name][end] };
}
