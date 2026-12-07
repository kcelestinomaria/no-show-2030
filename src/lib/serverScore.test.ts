import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { options } from '../content/options';
import { buildContext, idealLog, MODEL_VERSION, scoreRun, type RunLog } from '../model';
import { eventsToLog, scoreEvents, type EventRow, type RunRow } from './serverScore';

const town = options[0].id;
const ctx = buildContext(options[0]);
const run: RunRow = {
  option_id: town,
  model_version: MODEL_VERSION,
  clock_allowed_s: 300,
  clock_used_s: 240,
};

/** The event rows a run would store for a log. */
function rowsFor(log: RunLog): EventRow[] {
  return [
    ...log.decisions.map((d, i) => ({
      kind: 'decision' as const,
      at_s: String(10 + i),
      seat_key: d.decider,
      payload: { ...d },
    })),
    ...log.infractions.map((x) => ({
      kind: 'infraction' as const,
      at_s: x.at,
      seat_key: 'scania',
      payload: { kind: x.kind },
    })),
  ];
}

const mixed: RunLog = {
  ...idealLog(ctx),
  decisions: idealLog(ctx).decisions.map((d, i) => ({
    ...d,
    showedUp: i % 3 !== 0,
    share: i % 2 ? 0.8 : 0.5,
    why: 'a reason',
  })),
  infractions: [
    { kind: 'grass', at: 12 },
    { kind: 'horn', at: 40 },
  ],
};

describe('eventsToLog', () => {
  it('rebuilds the RunLog from stored events, with the clock', () => {
    const log = eventsToLog(run, rowsFor(mixed));
    expect(log.optionId).toBe(town);
    expect(log.decisions).toHaveLength(mixed.decisions.length);
    expect(log.decisions[0]).toEqual({
      rel: mixed.decisions[0].rel,
      decider: mixed.decisions[0].decider,
      showedUp: false,
      share: 0.5,
      seconds: 0,
    });
    expect(log.infractions).toEqual(mixed.infractions);
    expect(log.clock).toEqual({ allowedS: 300, usedS: 240 });
  });

  it('never passes free text to the model, and skips unknown infractions', () => {
    const log = eventsToLog({ ...run, clock_used_s: null }, [
      ...rowsFor(mixed),
      { kind: 'infraction', at_s: 5, seat_key: 'scania', payload: { kind: 'jaywalking' } },
    ]);
    expect(log.decisions.every((d) => !('why' in d))).toBe(true);
    expect(log.infractions).toHaveLength(2);
    expect(log.clock).toBeUndefined();
  });
});

describe('scoreEvents', () => {
  it('gives the same score as the model run in the browser', () => {
    const outcome = scoreEvents(run, rowsFor(mixed));
    if (!outcome.ok) throw new Error(outcome.message);
    const direct = scoreRun(ctx, eventsToLog(run, rowsFor(mixed)));
    expect(outcome.row.score).toEqual(direct);
    expect(outcome.row).toMatchObject({
      model_version: MODEL_VERSION,
      rdi: Number(direct.rdi.toFixed(3)),
      par_share: Number(direct.parShare.toFixed(4)),
    });
  });

  it('rounds every number to fit its column', () => {
    const outcome = scoreEvents(run, rowsFor(idealLog(ctx)));
    if (!outcome.ok) throw new Error(outcome.message);
    const { rdi, par, par_share, profit_index, planet_index, gap } = outcome.row;
    for (const [x, lo, hi] of [
      [rdi, 0, 100],
      [par, 0, 100],
      [par_share, 0, 1],
      [profit_index, 0, 1],
      [planet_index, 0, 1],
      [gap, -1, 1],
    ]) {
      expect(x).toBeGreaterThanOrEqual(lo);
      expect(x).toBeLessThanOrEqual(hi);
    }
  });

  it('refuses a run from another model version or an unknown town', () => {
    expect(scoreEvents({ ...run, model_version: 'rdi-0.9.0' }, [])).toMatchObject({
      ok: false,
      reason: 'old-model',
    });
    expect(scoreEvents({ ...run, option_id: 'atlantis' }, [])).toMatchObject({
      ok: false,
      reason: 'unknown-town',
    });
  });
});

describe('the server bundle (supabase/functions/_shared/score.js)', () => {
  it('scores exactly like the source, for every town (run `npm run build:score` if not)', async () => {
    const file = join(import.meta.dirname, '../../supabase/functions/_shared/score.js');
    const bundle = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as {
      MODEL_VERSION: string;
      scoreEvents: typeof scoreEvents;
    };
    expect(bundle.MODEL_VERSION).toBe(MODEL_VERSION);
    for (const option of options) {
      const c = buildContext(option);
      const r = { ...run, option_id: option.id };
      for (const log of [idealLog(c), { ...mixed, optionId: option.id }]) {
        expect(bundle.scoreEvents(r, rowsFor(log))).toEqual(scoreEvents(r, rowsFor(log)));
      }
    }
  });
});
