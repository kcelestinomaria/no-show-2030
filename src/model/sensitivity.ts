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

export interface Importance {
  param: ParamName;
  tier: Tier;
  /** Share of the score's variance explained by this parameter alone (first-order index), 0 to 1. */
  share: number;
}

/**
 * Which uncertain parameters the score depends on, allowing for all of them varying together.
 * First-order index S_i = Var(E[Y | X_i]) / Var(Y), estimated by binning the draws of each
 * parameter into 20 equal bins (Saltelli et al. 2008, ch. 4). It is an estimate: with the
 * default draws it is stable to about +/- 0.02 (checked in the tests).
 */
export function importance(ctx: Context, log: RunLog, draws = 4000, seed = 2030): Importance[] {
  const next = rng(seed);
  const names = Object.keys(PARAMS) as ParamName[];
  const xs: number[][] = names.map(() => []);
  const ys: number[] = [];
  for (let i = 0; i < draws; i++) {
    const p: ParamValues = { ...DEFAULTS };
    names.forEach((name, k) => {
      const { low, high } = PARAMS[name];
      const u = next();
      xs[k].push(u);
      p[name] = low + (high - low) * u;
    });
    ys.push(rdiOnly(ctx, log, p));
  }
  const mean = ys.reduce((a, b) => a + b, 0) / draws;
  const variance = ys.reduce((a, y) => a + (y - mean) ** 2, 0) / draws;
  const BINS = 20;
  return names
    .map((param, k) => {
      const sum = new Array<number>(BINS).fill(0);
      const count = new Array<number>(BINS).fill(0);
      xs[k].forEach((u, i) => {
        const b = Math.min(BINS - 1, Math.floor(u * BINS));
        sum[b] += ys[i];
        count[b] += 1;
      });
      let between = 0;
      for (let b = 0; b < BINS; b++) {
        if (count[b]) between += (count[b] / draws) * (sum[b] / count[b] - mean) ** 2;
      }
      // Binning adds a little noise-variance; remove its expected size.
      const bias = (variance / draws) * (BINS - 1);
      const share = variance > 0 ? Math.max(0, Math.min(1, (between - bias) / variance)) : 0;
      return { param, tier: PARAMS[param].tier, share };
    })
    .sort((a, b) => b.share - a.share);
}

/**
 * How often run A scores higher than run B when every parameter is drawn from its range.
 * 1 means A wins under every assumption we allow; 0.5 means the model cannot tell them apart.
 * This is the claim the model can defend best: the number is uncertain, the ranking is firmer.
 */
export function winRate(ctx: Context, a: RunLog, b: RunLog, draws = 2000, seed = 2030): number {
  const next = rng(seed);
  let wins = 0;
  let ties = 0;
  for (let i = 0; i < draws; i++) {
    const p: ParamValues = { ...DEFAULTS };
    for (const name of Object.keys(PARAMS) as ParamName[]) {
      const { low, high } = PARAMS[name];
      p[name] = low + (high - low) * next();
    }
    const x = rdiOnly(ctx, a, p);
    const y = rdiOnly(ctx, b, p);
    if (x > y + 1e-9) wins++;
    else if (Math.abs(x - y) <= 1e-9) ties++;
  }
  return (wins + ties / 2) / draws;
}
