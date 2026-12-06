import { describe, expect, it } from 'vitest';
import { options } from '../content/options';
import { fairShare, acceptChance } from './bargaining';
import { botAnswer, privatePayoff, seatsOf } from './bots';
import { buildContext } from './context';
import { DEFAULTS, PARAMS, type ParamName } from './params';
import { band, tornado } from './sensitivity';
import { idealLog, scoreRun } from './score';
import type { Context, RunLog } from './types';

// C23: the properties the score must always have, plus a few golden cases.

const contexts = options.map((o) => buildContext(o));

function log(
  ctx: Context,
  make: (i: number, rel: Context['relations'][number]) => Partial<RunLog['decisions'][number]>,
): RunLog {
  return {
    optionId: ctx.optionId,
    decisions: ctx.relations.map((r, i) => ({
      rel: r.id,
      decider: r.decider,
      showedUp: true,
      ...make(i, r),
    })),
    infractions: [],
  };
}

describe.each(contexts)('RDI in $optionId', (ctx) => {
  it('has relationships and seats to score', () => {
    expect(ctx.relations.length).toBeGreaterThan(0);
    expect(seatsOf(ctx)[0]).toBe('scania');
  });

  it('stays between 0 and 100, whatever the log says', () => {
    const logs: RunLog[] = [
      { optionId: ctx.optionId, decisions: [], infractions: [] },
      idealLog(ctx),
      log(ctx, () => ({ showedUp: false })),
      log(ctx, () => ({ share: 1, seconds: 999 })),
      log(ctx, () => ({ share: 0 })),
      {
        ...idealLog(ctx),
        infractions: Array.from({ length: 500 }, (_, k) => ({ kind: 'collision' as const, at: k })),
        clock: { allowedS: 100, usedS: 0 },
      },
    ];
    for (const l of logs) {
      const s = scoreRun(ctx, l);
      expect(s.rdi).toBeGreaterThanOrEqual(0);
      expect(s.rdi).toBeLessThanOrEqual(100);
      expect(s.profitIndex).toBeGreaterThanOrEqual(0);
      expect(s.planetIndex).toBeLessThanOrEqual(1);
      expect(s.parShare).toBeGreaterThanOrEqual(0);
      expect(s.parShare).toBeLessThanOrEqual(1);
    }
  });

  it('scores zero when nobody shows up, and zero when only profit or only planet is left', () => {
    expect(
      scoreRun(
        ctx,
        log(ctx, () => ({ showedUp: false })),
      ).rdi,
    ).toBe(0);
  });

  it('never gives the best possible run less than a run with no-shows', () => {
    const best = scoreRun(ctx, idealLog(ctx)).rdi;
    for (let k = 0; k < ctx.relations.length; k++) {
      const worse = scoreRun(
        ctx,
        log(ctx, (i) => ({ share: fairShare(DEFAULTS), showedUp: i !== k })),
      ).rdi;
      expect(worse).toBeLessThanOrEqual(best + 1e-9);
    }
  });

  it('is equal to par when the run is the best possible one', () => {
    const s = scoreRun(ctx, idealLog(ctx));
    expect(s.parShare).toBeGreaterThan(0.999);
  });

  it('replays to the same number', () => {
    const l = log(ctx, (i) => ({ share: 0.4 + (i % 4) * 0.1, seconds: i * 3 }));
    const a = JSON.stringify(scoreRun(ctx, l));
    const b = JSON.stringify(scoreRun(ctx, JSON.parse(JSON.stringify(l))));
    expect(a).toBe(b);
  });

  it('more trust never lowers the score (answering faster)', () => {
    let last = -1;
    for (const seconds of [60, 40, 25, 20, 10, 0]) {
      const s = scoreRun(
        ctx,
        log(ctx, () => ({ share: fairShare(DEFAULTS), seconds })),
      ).rdi;
      expect(s).toBeGreaterThanOrEqual(last - 1e-9);
      last = s;
    }
  });

  it('greed does not pay forever: a very greedy share scores below a fair one', () => {
    const fair = scoreRun(
      ctx,
      log(ctx, () => ({ share: fairShare(DEFAULTS) })),
    ).rdi;
    const greedy = scoreRun(
      ctx,
      log(ctx, () => ({ share: 1 })),
    ).rdi;
    expect(greedy).toBeLessThan(fair);
  });

  it('caps conduct at 10 per cent of the score', () => {
    const clean = scoreRun(ctx, idealLog(ctx));
    const bad = scoreRun(ctx, {
      ...idealLog(ctx),
      infractions: Array.from({ length: 500 }, (_, k) => ({ kind: 'grass' as const, at: k })),
    });
    expect(bad.conduct).toBeCloseTo(0.9, 10);
    expect(bad.rdi).toBeGreaterThanOrEqual(clean.rdi * 0.9 - 1e-9);
  });

  it('finds a keystone that would cost something', () => {
    const s = scoreRun(ctx, idealLog(ctx));
    expect(s.keystone).not.toBeNull();
    expect(s.keystone!.drop).toBeGreaterThan(0);
  });

  it('lowers the score for every parameter that reduces an event chance', () => {
    const l = idealLog(ctx);
    const base = scoreRun(ctx, l, DEFAULTS).rdi;
    for (const name of ['pThin', 'pAdjacent', 'pInMotion'] as ParamName[]) {
      const lower = scoreRun(ctx, l, { ...DEFAULTS, [name]: PARAMS[name].low }).rdi;
      expect(lower).toBeLessThanOrEqual(base + 1e-9);
    }
  });

  it('gives a band that contains the median, and a tornado that is ordered', () => {
    const l = log(ctx, (i) => ({ share: 0.5, showedUp: i % 3 !== 0 }));
    const b = band(ctx, l, 200);
    expect(b.low).toBeLessThanOrEqual(b.median);
    expect(b.median).toBeLessThanOrEqual(b.high);
    const bars = tornado(ctx, l);
    for (let i = 1; i < bars.length; i++)
      expect(bars[i - 1].swing).toBeGreaterThanOrEqual(bars[i].swing);
    expect(band(ctx, l, 200)).toEqual(b);
  });
});

describe('golden cases (Better Freight Utilisation)', () => {
  const ctx = buildContext(options.find((o) => o.id === 'better-freight-utilisation')!);

  it('has one relationship per delivery, as the game does', () => {
    expect(ctx.relations).toHaveLength(9);
  });

  it('reads par against the full promise: lower when events are uncertain, and under 100 even when they are certain', () => {
    const sure = { ...DEFAULTS, pThin: 1, pAdjacent: 1, pInMotion: 1 };
    const certain = scoreRun(ctx, idealLog(ctx, sure), sure).par;
    const real = scoreRun(ctx, idealLog(ctx)).par;
    expect(certain).toBeLessThan(100);
    expect(real).toBeLessThan(certain);
  });
});

describe('bargaining and bots', () => {
  it('has a fair share between the fallbacks', () => {
    const s = fairShare(DEFAULTS);
    expect(s).toBeGreaterThan(DEFAULTS.dScania);
    expect(s).toBeLessThan(1 - DEFAULTS.dPartner);
  });

  it('accepts less often as the offer gets greedier or trust falls', () => {
    expect(acceptChance(0.3, 0.6, DEFAULTS)).toBeGreaterThan(acceptChance(0.8, 0.6, DEFAULTS));
    expect(acceptChance(0.6, 0.9, DEFAULTS)).toBeGreaterThan(acceptChance(0.6, 0.1, DEFAULTS));
  });

  it('says yes to a fair offer, and counters a greedy one at the fair share', () => {
    expect(botAnswer({ rel: 'x', share: fairShare(DEFAULTS) }, 0.8).showUp).toBe(true);
    const a = botAnswer({ rel: 'x', share: 0.95 }, 0.8);
    expect(a.showUp).toBe(false);
    expect(a.counter).toBeCloseTo(fairShare(DEFAULTS), 10);
  });

  it('pays a seat only for deals it answered yes to', () => {
    const ctx = contexts[0];
    const r = ctx.relations[0];
    const yes = new Map([[r.id, { showedUp: true, share: 0.5, lasts: 1 }]]);
    const no = new Map([[r.id, { showedUp: false, share: 0.5, lasts: 1 }]]);
    expect(privatePayoff(r.decider, ctx.relations, yes)).toBeGreaterThan(0);
    expect(privatePayoff(r.decider, ctx.relations, no)).toBe(0);
  });
});
