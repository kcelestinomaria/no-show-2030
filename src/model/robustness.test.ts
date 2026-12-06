import { describe, expect, it } from 'vitest';
import { options } from '../content/options';
import { buildContext } from './context';
import { cleanLog } from './input';
import { DEFAULTS, PARAMS, type ParamName } from './params';
import { fairShare } from './bargaining';
import { band, importance, rng, winRate } from './sensitivity';
import { idealLog, scoreRun } from './score';
import type { Context, RunLog, Score } from './types';

// C23/C24: the checks an evaluator would run. Bad input, extreme settings, and whether the
// uncertainty estimates can be trusted.

const contexts = options.map((o) => buildContext(o));

function numbers(x: unknown, out: number[] = []): number[] {
  if (typeof x === 'number') out.push(x);
  else if (Array.isArray(x)) x.forEach((v) => numbers(v, out));
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => numbers(v, out));
  return out;
}

/** A log full of nonsense, from a seeded generator. */
function garbage(ctx: Context, next: () => number): RunLog {
  const junk = [NaN, Infinity, -Infinity, -5, 7, 1e9, 0, 1, 0.5, undefined];
  const pick = () => junk[Math.floor(next() * junk.length)] as number;
  return {
    optionId: next() < 0.5 ? ctx.optionId : 'something-else',
    decisions: Array.from({ length: Math.floor(next() * 40) }, () => ({
      rel:
        next() < 0.2
          ? 'not-a-relationship'
          : ctx.relations[Math.floor(next() * ctx.relations.length)].id,
      decider: next() < 0.3 ? 'scania' : ctx.relations[0].decider,
      showedUp: next() < 0.5,
      share: next() < 0.6 ? pick() : undefined,
      seconds: next() < 0.6 ? pick() : undefined,
      faded: next() < 0.5,
    })),
    infractions: Array.from({ length: Math.floor(next() * 300) }, () => ({
      kind: (['grass', 'collision', 'horn', 'speeding', 'jaywalking'] as const)[
        Math.floor(next() * 5)
      ] as 'grass',
      at: pick(),
    })),
    clock: next() < 0.5 ? { allowedS: pick(), usedS: pick() } : undefined,
  };
}

describe('bad input cannot fool the score', () => {
  const ctx = contexts[0];

  it('ignores answers for relationships that do not exist', () => {
    const { log, warnings } = cleanLog(ctx, {
      optionId: ctx.optionId,
      decisions: [{ rel: 'made-up', decider: 'scania', showedUp: true }],
      infractions: [],
    });
    expect(log.decisions).toHaveLength(0);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('counts only the first answer to a relationship', () => {
    const r = ctx.relations[0];
    const a = scoreRun(ctx, {
      optionId: ctx.optionId,
      decisions: [
        { rel: r.id, decider: r.decider, showedUp: false },
        { rel: r.id, decider: r.decider, showedUp: true },
      ],
      infractions: [],
    });
    expect(a.relations.find((x) => x.id === r.id)?.showedUp).toBe(false);
    expect(a.warnings.join(' ')).toMatch(/second answer/);
  });

  it('takes the decider from the town, not from the log', () => {
    const r = ctx.relations[0];
    const honest = scoreRun(ctx, {
      optionId: ctx.optionId,
      decisions: [{ rel: r.id, decider: r.decider, showedUp: true }],
      infractions: [],
    });
    const lying = scoreRun(ctx, {
      optionId: ctx.optionId,
      decisions: [{ rel: r.id, decider: 'someone-else', showedUp: true }],
      infractions: [],
    });
    expect({ ...lying, warnings: [] }).toEqual({ ...honest, warnings: [] });
  });

  it('drops a share outside 0 to 1 instead of using it', () => {
    const r = ctx.relations[0];
    const base = { rel: r.id, decider: r.decider, showedUp: true };
    const bad = scoreRun(ctx, {
      optionId: ctx.optionId,
      decisions: [{ ...base, share: 5 }],
      infractions: [],
    });
    const none = scoreRun(ctx, { optionId: ctx.optionId, decisions: [base], infractions: [] });
    expect(bad.rdi).toBe(none.rdi);
    expect(bad.warnings.length).toBeGreaterThan(0);
  });

  it.each(contexts)('survives 300 garbage logs in $optionId with finite numbers in range', (c) => {
    const next = rng(7);
    for (let i = 0; i < 300; i++) {
      const s: Score = scoreRun(c, garbage(c, next));
      expect(numbers(s).every(Number.isFinite)).toBe(true);
      expect(s.rdi).toBeGreaterThanOrEqual(0);
      expect(s.rdi).toBeLessThanOrEqual(100);
      expect(s.conduct).toBeGreaterThanOrEqual(0.9 - 1e-12);
      expect(s.parShare).toBeLessThanOrEqual(1);
    }
  });

  it('does not change the log it is given', () => {
    const next = rng(3);
    const l = garbage(ctx, next);
    const before = JSON.stringify(l);
    scoreRun(ctx, l);
    expect(JSON.stringify(l)).toBe(before);
  });
});

describe.each(contexts)('properties in $optionId', (ctx) => {
  it('does not depend on the order the answers arrive in', () => {
    const l = idealLog(ctx);
    const shuffled = { ...l, decisions: [...l.decisions].reverse() };
    expect(scoreRun(ctx, shuffled)).toEqual(scoreRun(ctx, l));
  });

  it('never rises when a conduct infraction is added', () => {
    const base = idealLog(ctx);
    let last = scoreRun(ctx, base).rdi;
    for (let k = 1; k <= 10; k++) {
      const now = scoreRun(ctx, {
        ...base,
        infractions: Array.from({ length: k }, (_, i) => ({ kind: 'collision' as const, at: i })),
      }).rdi;
      expect(now).toBeLessThanOrEqual(last + 1e-9);
      last = now;
    }
  });

  it('never rises when a partner who showed up at a fair share does not', () => {
    const base = idealLog(ctx);
    const top = scoreRun(ctx, base).rdi;
    for (const d of base.decisions) {
      const without = {
        ...base,
        decisions: base.decisions.map((x) => (x.rel === d.rel ? { ...x, showedUp: false } : x)),
      };
      expect(scoreRun(ctx, without).rdi).toBeLessThanOrEqual(top + 1e-9);
    }
  });

  it('is zero when no event can arrive, and stays in range at every parameter extreme', () => {
    expect(
      scoreRun(ctx, idealLog(ctx), { ...DEFAULTS, pThin: 0, pAdjacent: 0, pInMotion: 0 }).rdi,
    ).toBe(0);
    for (const name of Object.keys(PARAMS) as ParamName[]) {
      for (const end of ['low', 'high'] as const) {
        const s = scoreRun(ctx, idealLog(ctx), { ...DEFAULTS, [name]: PARAMS[name][end] });
        expect(numbers(s).every(Number.isFinite)).toBe(true);
        expect(s.rdi).toBeGreaterThanOrEqual(0);
        expect(s.rdi).toBeLessThanOrEqual(100);
      }
    }
  });

  it('keeps the profit and planet indices separate: no planet means no score, however much profit', () => {
    const noPlanet = { ...DEFAULTS, rebound: 1 };
    expect(scoreRun(ctx, idealLog(ctx), noPlanet).rdi).toBe(0);
  });

  it('gives the fair share the most trust (benevolence peaks at fair)', () => {
    const f = fairShare(DEFAULTS);
    const trustAt = (share: number) =>
      scoreRun(ctx, {
        optionId: ctx.optionId,
        decisions: ctx.relations.map((r) => ({
          rel: r.id,
          decider: r.decider,
          showedUp: true,
          share,
        })),
        infractions: [],
      }).relations[0].trust;
    expect(trustAt(f)).toBeGreaterThan(trustAt(f + 0.2));
    expect(trustAt(f)).toBeGreaterThan(trustAt(Math.max(0, f - 0.2)));
  });
});

describe('the uncertainty estimates can be trusted', () => {
  const ctx = contexts[0];
  const l = {
    ...idealLog(ctx),
    decisions: idealLog(ctx).decisions.map((d, i) => ({ ...d, showedUp: i % 3 !== 0 })),
  };

  it('gives a band that does not move when you draw more', () => {
    const a = band(ctx, l, 2000, 1);
    const b = band(ctx, l, 8000, 2);
    expect(Math.abs(a.median - b.median)).toBeLessThan(1.5);
    expect(Math.abs(a.low - b.low)).toBeLessThan(2);
    expect(Math.abs(a.high - b.high)).toBeLessThan(2);
  });

  it('gives importances that are stable, add up to at most about one, and name the event chances', () => {
    const a = importance(ctx, l, 4000, 1);
    const b = importance(ctx, l, 12000, 2);
    const total = a.reduce((n, x) => n + x.share, 0);
    expect(total).toBeLessThan(1.1);
    for (const x of a.slice(0, 5)) {
      expect(Math.abs(x.share - (b.find((y) => y.param === x.param)?.share ?? 0))).toBeLessThan(
        0.06,
      );
    }
    expect(
      a
        .slice(0, 3)
        .map((x) => x.param)
        .some((p) => ['pThin', 'pAdjacent', 'pInMotion', 'shareRef'].includes(p)),
    ).toBe(true);
  });
});

describe('the assumptions register', () => {
  it.each(Object.entries(PARAMS))(
    '%s has a value inside its range and a source note',
    (_name, p) => {
      expect(p.low).toBeLessThanOrEqual(p.value);
      expect(p.value).toBeLessThanOrEqual(p.high);
      expect(['A', 'B', 'C']).toContain(p.tier);
      expect(p.note.length).toBeGreaterThan(10);
    },
  );

  it('never lets conduct take more than 10 per cent', () => {
    expect(PARAMS.conductCap.high).toBeLessThanOrEqual(0.1);
  });
});

describe.each(contexts)('rankings are firmer than scores in $optionId', (ctx) => {
  const ideal = idealLog(ctx);
  const f = fairShare(DEFAULTS);
  const withShare = (share: number): RunLog => ({
    ...ideal,
    decisions: ideal.decisions.map((d) => ({ ...d, share })),
  });
  const losing = (n: number): RunLog => ({
    ...ideal,
    decisions: ideal.decisions.map((d, i) => ({ ...d, showedUp: i >= n })),
  });

  it('a fair run beats a run missing a third of its partners under every assumption', () => {
    expect(winRate(ctx, ideal, losing(Math.ceil(ctx.relations.length / 3)))).toBeGreaterThan(0.99);
  });

  it('a run with more partners beats one with fewer, nearly always', () => {
    expect(winRate(ctx, losing(1), losing(Math.ceil(ctx.relations.length / 2)))).toBeGreaterThan(
      0.95,
    );
  });

  it('a fair dealer beats a very greedy one in most draws, and the model says how many', () => {
    const rate = winRate(ctx, withShare(f), withShare(0.95));
    expect(rate).toBeGreaterThan(0.8);
  });

  it('cannot tell a run from itself', () => {
    expect(winRate(ctx, ideal, ideal)).toBe(0.5);
  });
});
