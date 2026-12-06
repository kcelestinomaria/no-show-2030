import { DEFAULTS, PARAMS, atEnd, type ParamName } from './params';
import { rdiOnly } from './score';
import type { Context, ParamValues, RunLog, Tier } from './types';

// C22: how sure is the score? Two answers.
//  - band: draw every parameter from its range ~2,000 times and report a median and an 80% band.
//  - tornado: move one parameter at a time to its low and high end and rank by swing.

/** Small seeded generator (mulberry32), so a band is the same every time. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Band {
  median: number;
  low: number;
  high: number;
  draws: number;
}

const quantile = (sorted: number[], q: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

/** "62, likely 55 to 69": the median and the 10th to 90th percentile across parameter draws. */
export function band(ctx: Context, log: RunLog, draws = 2000, seed = 2030): Band {
  const next = rng(seed);
  const values: number[] = [];
  for (let i = 0; i < draws; i++) {
    const p: ParamValues = { ...DEFAULTS };
    for (const name of Object.keys(PARAMS) as ParamName[]) {
      const { low, high } = PARAMS[name];
      p[name] = low + (high - low) * next();
    }
    values.push(rdiOnly(ctx, log, p));
  }
  values.sort((a, b) => a - b);
  return {
    median: quantile(values, 0.5),
    low: quantile(values, 0.1),
    high: quantile(values, 0.9),
    draws,
  };
}

export interface Bar {
  param: ParamName;
  tier: Tier;
  /** Score with the parameter at its low and high end. */
  atLow: number;
  atHigh: number;
  swing: number;
}

/** The parameters that move the score most, biggest first. */
export function tornado(ctx: Context, log: RunLog, top = 5): Bar[] {
  const bars = (Object.keys(PARAMS) as ParamName[]).map((param) => {
    const atLow = rdiOnly(ctx, log, atEnd(param, 'low'));
    const atHigh = rdiOnly(ctx, log, atEnd(param, 'high'));
    return { param, tier: PARAMS[param].tier, atLow, atHigh, swing: Math.abs(atHigh - atLow) };
  });
  return bars.sort((a, b) => b.swing - a.swing).slice(0, top);
}
