import { acceptChance, fairShare, gap as gapOf } from './bargaining';
import { DEFAULTS, eventChance } from './params';
import {
  ability,
  benevolence,
  discountedSurvival,
  integrity,
  maxSurvival,
  trust,
  yearlySurvival,
} from './trust';
import { conductFactor } from './conduct';
import { cleanLog } from './input';
import {
  MODEL_VERSION,
  type Award,
  type Context,
  type DecisionRecord,
  type ParamValues,
  type Relation,
  type RelationScore,
  type RunLog,
  type Score,
} from './types';

// Step 4: the score. A pure function of (context, log, parameters). No clock, no randomness,
// no I/O: the same log always gives the same number, so a score can be re-run by anyone.

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/**
 * How much of a relationship's promise is likely to arrive. Each consequence needs all of its
 * own events, so its chance is their product; the relationship's chance is the average over its
 * consequences. (Averaging per consequence, not multiplying across them, keeps an action with
 * many consequences from being punished for having many.) No consequences means nothing waits.
 */
function phi(units: Relation['econ'], p: ParamValues): number {
  if (units.length === 0) return 1;
  const sum = units.reduce(
    (n, events) => n + events.reduce((acc, e) => acc * eventChance(e.state, p), 1),
    0,
  );
  return sum / units.length;
}

interface Totals {
  profit: number;
  planet: number;
  relations: RelationScore[];
  built: Set<string>;
}

function relationScore(r: Relation, d: DecisionRecord | undefined, p: ParamValues): RelationScore {
  const share = d?.share ?? p.plainShare;
  const fair = fairShare(p);
  const g = gapOf(share, p);
  const t = trust(
    ability(d?.seconds, p),
    benevolence(g, p),
    integrity(r.kind === 'changed' && d?.faded === true, p),
  );
  const lasts = discountedSurvival(yearlySurvival(t, p), p) / maxSurvival(p);
  const phiEcon = phi(r.econ, p);
  const phiEnv = phi(r.env, p);
  const holds = d?.showedUp === true;
  return {
    id: r.id,
    decider: r.decider,
    showedUp: holds,
    share,
    fairShare: fair,
    gap: g,
    acceptChance: acceptChance(share, p.trustStart, p),
    trust: t,
    lasts,
    phiEcon,
    phiEnv,
    profit: holds ? share * r.value * lasts * phiEcon : 0,
    planet: holds ? r.avoided * lasts * phiEnv * (1 - p.rebound) : 0,
  };
}

function totals(ctx: Context, byRel: Map<string, DecisionRecord>, p: ParamValues): Totals {
  const relations = ctx.relations.map((r) => relationScore(r, byRel.get(r.id), p));
  const built = new Set<string>();
  for (const a of ctx.actions) {
    if (a.relationIds.some((id) => relations.find((x) => x.id === id)?.showedUp)) built.add(a.id);
  }
  return {
    profit: relations.reduce((n, r) => n + r.profit, 0),
    planet: relations.reduce((n, r) => n + r.planet, 0),
    relations,
    built,
  };
}

/**
 * What an action is expected to be worth if it all works: the reference for its cost. Costs are
 * a fraction of this, so an action with thin events is cheap to build but pays little, instead
 * of being an automatic loss.
 */
function expected(ctx: Context, actionId: string, key: 'value' | 'avoided', p: ParamValues) {
  const ids = ctx.actions.find((a) => a.id === actionId)?.relationIds ?? [];
  return ctx.relations
    .filter((r) => ids.includes(r.id))
    .reduce(
      (n, r) =>
        key === 'value'
          ? n + p.shareRef * r.value * phi(r.econ, p)
          : n + r.avoided * phi(r.env, p) * (1 - p.rebound),
      0,
    );
}

/** Net profit and net planet for a set of built actions. */
function net(ctx: Context, t: Totals, p: ParamValues) {
  let invest = 0;
  let footprint = 0;
  for (const id of t.built) {
    invest += p.investment * expected(ctx, id, 'value', p);
    footprint += p.footprint * expected(ctx, id, 'avoided', p);
  }
  return { P: Math.max(0, t.profit - invest), S: Math.max(0, t.planet - footprint) };
}

/**
 * Two references. The scale (Pref, Sref) is the full promise: every event certain, everyone shows
 * up at the reference share, trust full. Par is what is reachable: the same, but with the real
 * event chances and a fair share. A run is read against both.
 */
function ideal(ctx: Context, p: ParamValues) {
  let P = 0;
  let S = 0;
  let Ppar = 0;
  let Spar = 0;
  const fair = fairShare(p);
  for (const r of ctx.relations) {
    P += p.shareRef * r.value;
    S += r.avoided * (1 - p.rebound);
    Ppar += fair * r.value * phi(r.econ, p);
    Spar += r.avoided * phi(r.env, p) * (1 - p.rebound);
  }
  let invest = 0;
  let footprint = 0;
  for (const a of ctx.actions) {
    invest += p.investment * expected(ctx, a.id, 'value', p);
    footprint += p.footprint * expected(ctx, a.id, 'avoided', p);
  }
  return {
    Pref: Math.max(1e-9, P * (1 - p.investment)),
    Sref: Math.max(1e-9, S * (1 - p.footprint)),
    Ppar: Math.max(0, Ppar - invest),
    Spar: Math.max(0, Spar - footprint),
  };
}

function awards(relations: RelationScore[], log: RunLog): Award[] {
  const out: Award[] = [];
  const delivered = relations.filter((r) => log.decisions.some((d) => d.rel === r.id));

  if (log.infractions.length === 0) {
    out.push({ id: 'clean-driver', to: 'room', detail: 'No fines.' });
  }

  const noShows = new Map<string, number>();
  for (const r of delivered)
    if (!r.showedUp) noShows.set(r.decider, (noShows.get(r.decider) ?? 0) + 1);
  const ghost = [...noShows.entries()].sort((a, b) => b[1] - a[1])[0];
  if (ghost)
    out.push({
      id: 'ghost-of-2030',
      to: ghost[0],
      detail: `${ghost[1]} no-show${ghost[1] === 1 ? '' : 's'}.`,
    });

  const priced = delivered.filter(
    (r) => log.decisions.find((d) => d.rel === r.id)?.share !== undefined,
  );
  const gaps = new Map<string, number[]>();
  for (const r of priced) gaps.set(r.decider, [...(gaps.get(r.decider) ?? []), Math.abs(r.gap)]);
  const fair = [...gaps.entries()]
    .map(([who, g]) => [who, g.reduce((a, b) => a + b, 0) / g.length] as const)
    .sort((a, b) => a[1] - b[1])[0];
  if (fair)
    out.push({
      id: 'fair-dealer',
      to: fair[0],
      detail: `Offers within ${(fair[1] * 100).toFixed(0)} points of fair.`,
    });

  const hard = priced.filter((r) => r.showedUp).sort((a, b) => b.share - a.share)[0];
  if (hard)
    out.push({
      id: 'hard-bargainer',
      to: hard.decider,
      detail: `Accepted a ${(hard.share * 100).toFixed(0)}% share.`,
    });

  return out;
}

function core(ctx: Context, log: RunLog, p: ParamValues) {
  const byRel = new Map(log.decisions.map((d) => [d.rel, d]));
  const t = totals(ctx, byRel, p);
  const { P, S } = net(ctx, t, p);
  const ref = ideal(ctx, p);
  const profitIndex = clamp(P / ref.Pref);
  const planetIndex = clamp(S / ref.Sref);
  const conduct = conductFactor(log.infractions, p);
  const base = 100 * Math.sqrt(profitIndex * planetIndex) * conduct;
  const left = log.clock ? clamp(1 - log.clock.usedS / Math.max(1, log.clock.allowedS)) : 0;
  const timeBonus = base > 0 ? p.timeBonusMax * left : 0;
  const rdi = clamp(base + timeBonus, 0, 100);
  const par = 100 * Math.sqrt(clamp(ref.Ppar / ref.Pref) * clamp(ref.Spar / ref.Sref));
  return { t, profitIndex, planetIndex, conduct, timeBonus, rdi, par };
}

/** Only the 0 to 100 number. Used by the sensitivity runs, which call it thousands of times. */
export function rdiOnly(ctx: Context, rawLog: RunLog, params: ParamValues = DEFAULTS): number {
  return core(ctx, cleanLog(ctx, rawLog).log, params).rdi;
}

/** The score of one run. Pure: same inputs, same output. */
export function scoreRun(ctx: Context, rawLog: RunLog, params: ParamValues = DEFAULTS): Score {
  const { log, warnings } = cleanLog(ctx, rawLog);
  const r = core(ctx, log, params);

  // Keystone risk: take each partner out in turn and see how far the score falls.
  let keystone: Score['keystone'] = null;
  for (const actor of new Set(ctx.relations.map((x) => x.decider))) {
    const without: RunLog = {
      ...log,
      decisions: log.decisions.map((d) => (d.decider === actor ? { ...d, showedUp: false } : d)),
    };
    const drop = r.rdi - core(ctx, without, params).rdi;
    if (drop > (keystone?.drop ?? 0)) {
      keystone = { actorId: actor, drop, share: r.rdi > 0 ? drop / r.rdi : 0 };
    }
  }

  return {
    modelVersion: MODEL_VERSION,
    rdi: r.rdi,
    par: r.par,
    parShare: r.par > 0 ? clamp(r.rdi / r.par) : 0,
    profitIndex: r.profitIndex,
    planetIndex: r.planetIndex,
    gap: r.profitIndex - r.planetIndex,
    conduct: r.conduct,
    timeBonus: r.timeBonus,
    relations: r.t.relations,
    keystone,
    awards: awards(r.t.relations, log),
    warnings,
  };
}

/** The score of the best possible run: the same call with everyone showing up at a fair share. */
export function idealLog(ctx: Context, p: ParamValues = DEFAULTS): RunLog {
  return {
    optionId: ctx.optionId,
    decisions: ctx.relations.map((r) => ({
      rel: r.id,
      decider: r.decider,
      share: fairShare(p),
      showedUp: true,
      seconds: 0,
    })),
    infractions: [],
  };
}
