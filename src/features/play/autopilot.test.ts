import { describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import { DRIVERS, simulate } from './autopilot';
import { buildTown } from './town';

// N24: the clock against a scripted driver. `npm run playtest:sim` prints the whole table.

const towns = options.map((o) => ({ option: o, town: buildTown(o) }));
const SEEDS = [1, 2, 3];

function table() {
  return towns.flatMap(({ option, town }) =>
    DRIVERS.map((d) => {
      const runs = SEEDS.map((seed) => simulate(town, d, seed));
      const avg = (f: (r: (typeof runs)[number]) => number) =>
        runs.reduce((a, r) => a + f(r), 0) / runs.length;
      return {
        town: option.title,
        driver: d.name,
        stops: `${avg((r) => r.stopsMade).toFixed(1)} / ${runs[0].stopsTotal}`,
        made: `${Math.round(avg((r) => r.share) * 100)}%`,
        'time left': `${Math.round(avg((r) => r.timeLeftS))}s of ${runs[0].allowedS}s`,
        'slowest stop': `${Math.round(Math.max(...runs.flatMap((r) => r.perStop)))}s`,
        share: avg((r) => r.share),
      };
    }),
  );
}

describe('the round clock against a scripted driver (N24)', () => {
  const rows = table();
  if (process.env.SIM) {
    console.table(rows.map((r) => ({ ...r, share: undefined })));
    // Talking is what squeezes the clock: how long can a first-time room talk per answer?
    const first = DRIVERS.find((d) => d.name === 'first-time room')!;
    console.table(
      [15, 20, 25, 30, 35, 40, 50, 60].map((talkS) => ({
        'seconds per answer': talkS,
        ...Object.fromEntries(
          towns.map(({ option, town }) => [
            option.title,
            `${Math.round(simulate(town, { ...first, talkS }, 1).share * 100)}%`,
          ]),
        ),
      })),
    );
  }

  it('lets a driver who knows the town finish every stop', () => {
    for (const r of rows.filter((x) => x.driver === 'knows the town')) expect(r.share).toBe(1);
  });

  it('is not hopeless for a first-time room (at least half the stops)', () => {
    for (const r of rows.filter((x) => x.driver === 'first-time room'))
      expect(r.share).toBeGreaterThanOrEqual(0.5);
  });
});
