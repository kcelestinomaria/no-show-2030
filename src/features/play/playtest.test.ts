import { beforeEach, describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import type { Decision, DriveResult } from './Drive';
import { newGame } from './engine';
import { playtestRow, readPlaytests, savePlaytest, toCsv, toSheetRow } from './playtest';
import { buildTown } from './town';

beforeEach(() => window.localStorage.clear());

const option = options[0];
const town = buildTown(option);
const d = (n: number, extra: Partial<Decision>): Decision => ({
  n,
  rel: `r${n}`,
  decider: 'Hauliers',
  from: 'Scania',
  label: 'shares loads',
  to: 'Hauliers',
  kind: 'new',
  outcome: 'showed-up',
  why: '',
  ...extra,
});
const result: DriveResult = {
  stars: 0,
  state: newGame(town, 'room'),
  log: [
    d(1, { at: 20, seconds: 8, seat: 'hauliers' }),
    d(2, { at: 75, seconds: 31, seat: 'customers', decider: 'Customers', outcome: 'no-show' }),
    d(3, { at: 90, seconds: 4, seat: 'tech', bot: true }),
  ],
  infractions: [
    { kind: 'grass', at: 3 },
    { kind: 'grass', at: 9 },
    { kind: 'horn', at: 30 },
  ],
  clock: { allowedS: 225, usedS: 225 },
  bots: true,
};

describe('the playtest sheet (N24)', () => {
  const row = playtestRow(option, result, { id: 'run1', endedAt: 0, stopsTotal: 9 });

  it('fills in the numbers the run sheet asks for', () => {
    expect(row).toMatchObject({
      players: 3,
      stopsMade: 3,
      stopsTotal: 9,
      pct: 33,
      timeLeftS: 0,
      fines: { grass: 2, horn: 1 },
      noShows: 1,
      slowestStop: { seconds: 55 },
      longestTalk: { decider: 'Customers', seconds: 31 },
    });
  });

  it('makes a row in the run sheet’s column order, and a CSV', () => {
    expect(toSheetRow(1, { ...row, notes: 'a | b' })).toBe(
      `| 1 | 1970-01-01 | ${option.title} | 3 | yes | 3 / 9 | 33% | 0:00 | 2 grass, 1 horn | slowest stop: Scania shares loads Hauliers (55s); longest answer: Customers (31s) | a / b |`,
    );
    expect(toCsv([row]).split('\n')).toHaveLength(2);
  });

  it('saves each run once, and keeps the notes added later', () => {
    savePlaytest(row);
    savePlaytest({ ...row, notes: 'clock felt tight' });
    expect(readPlaytests()).toEqual([{ ...row, notes: 'clock felt tight' }]);
  });
});
