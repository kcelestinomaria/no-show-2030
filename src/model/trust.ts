import type { ParamValues } from './types';

// Step 2 and 3: trust (Mayer, Davis & Schoorman 1995) and how long a relationship lasts
// (Axelrod 1984: the shadow of the future).

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Ability: answered inside the shot clock. Slower answers lose trust in proportion. */
export function ability(seconds: number | undefined, p: ParamValues): number {
  if (seconds === undefined) return 1;
  const over = Math.max(0, seconds - p.shotClockS);
  return clamp(1 - over / p.shotClockS);
}

/** Benevolence: fair offers. 1 at the fair share, 0 at maxGap away from it. */
export function benevolence(gapValue: number, p: ParamValues): number {
  return clamp(1 - Math.abs(gapValue) / p.maxGap);
}

/** Integrity: old partners were not dropped carelessly. */
export function integrity(dropped: boolean, p: ParamValues): number {
  return dropped ? clamp(1 - p.fadePenalty) : 1;
}

/** T = mean of the three. */
export function trust(a: number, b: number, i: number): number {
  return (a + b + i) / 3;
}

/** Chance the relationship carries on each year. */
export function yearlySurvival(t: number, p: ParamValues): number {
  return clamp(t) ** p.survivalExponent;
}

/** Discounted survival over the years to 2030: M = sum_k (delta * sigma)^k. */
export function discountedSurvival(sigma: number, p: ParamValues): number {
  let m = 0;
  for (let k = 1; k <= p.horizonYears; k++) m += (p.discount * sigma) ** k;
  return m;
}

/** The most M can be (sigma = 1). Used to keep M between 0 and 1. */
export function maxSurvival(p: ParamValues): number {
  return discountedSurvival(1, p);
}
