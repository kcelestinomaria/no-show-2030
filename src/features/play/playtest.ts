import type { Option } from '../../domain/types';
import { readSetting, writeSetting } from '../../lib/storage';
import type { InfractionKind } from '../../model';
import type { DriveResult } from './Drive';

// N24: the playtest sheet, filled in by the game. Each room round writes one row with the
// numbers the run sheet asks for (docs/truck-town/RUN-SHEET.md, section 5): stops made, time
// left, fines, and where the room got stuck. The facilitator adds what felt wrong.

const KEY = 'truck-town:playtests';
const MAX = 100;

export interface PlaytestRow {
  /** The run, so a row is saved once. */
  id: string;
  /** ISO date and time the round ended. */
  at: string;
  town: string;
  /** People playing: the driver and every company a person answered for. */
  players: number;
  bots: boolean;
  stopsMade: number;
  stopsTotal: number;
  /** 0 to 100. */
  pct: number;
  /** Seconds left on the round clock, or null when there was none. */
  timeLeftS: number | null;
  fines: Partial<Record<InfractionKind, number>>;
  /** The stop that took longest, counting the drive there and the talk. */
  slowestStop: { label: string; seconds: number } | null;
  /** The longest answer from a company. */
  longestTalk: { decider: string; seconds: number } | null;
  noShows: number;
  /** Filled in by the facilitator. */
  notes: string;
}

export function playtestRow(
  option: Option,
  result: DriveResult,
  /** The run id, when the round ended, and how many deliveries the town has. */
  run: { id: string; endedAt: number; stopsTotal: number },
): PlaytestRow {
  const { log, infractions, clock } = result;
  const { id, endedAt } = run;
  const stopsTotal = Math.max(run.stopsTotal, log.length);
  const fines: Partial<Record<InfractionKind, number>> = {};
  for (const f of infractions) fines[f.kind] = (fines[f.kind] ?? 0) + 1;

  // Time per stop, from one answer to the next on the round clock.
  let slowest: PlaytestRow['slowestStop'] = null;
  let before = 0;
  for (const d of log) {
    if (d.at === undefined) continue;
    const seconds = Math.round(d.at - before);
    before = d.at;
    if (!slowest || seconds > slowest.seconds)
      slowest = { label: `${d.from} ${d.label} ${d.to}`, seconds };
  }
  let talk: PlaytestRow['longestTalk'] = null;
  for (const d of log)
    if (d.seconds !== undefined && (!talk || d.seconds > talk.seconds))
      talk = { decider: d.decider, seconds: Math.round(d.seconds) };

  const people = new Set(log.filter((d) => !d.bot && d.seat !== 'scania').map((d) => d.seat));
  return {
    id,
    at: new Date(endedAt).toISOString(),
    town: option.title,
    players: 1 + people.size,
    bots: result.bots,
    stopsMade: log.length,
    stopsTotal,
    pct: stopsTotal ? Math.round((log.length / stopsTotal) * 100) : 0,
    timeLeftS: clock ? Math.max(0, Math.round(clock.allowedS - clock.usedS)) : null,
    fines,
    slowestStop: slowest,
    longestTalk: talk,
    noShows: log.filter((d) => d.outcome === 'no-show').length,
    notes: '',
  };
}

export function readPlaytests(): PlaytestRow[] {
  try {
    const rows = JSON.parse(readSetting(KEY) ?? '[]') as PlaytestRow[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

/** Saves a row, or replaces the row with the same id (to add notes). */
export function savePlaytest(row: PlaytestRow): PlaytestRow[] {
  const rows = readPlaytests().filter((r) => r.id !== row.id);
  const next = [...rows, row].slice(-MAX);
  writeSetting(KEY, JSON.stringify(next));
  return next;
}

export function clearPlaytests(): void {
  writeSetting(KEY, '[]');
}

const clock = (s: number | null) =>
  s === null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const finesText = (f: PlaytestRow['fines']) =>
  Object.entries(f)
    .map(([k, n]) => `${n} ${k}`)
    .join(', ') || '0';

const stuckText = (r: PlaytestRow) =>
  [
    r.slowestStop && `slowest stop: ${r.slowestStop.label} (${r.slowestStop.seconds}s)`,
    r.longestTalk && `longest answer: ${r.longestTalk.decider} (${r.longestTalk.seconds}s)`,
  ]
    .filter(Boolean)
    .join('; ');

/** One row of the run sheet's playtest table, in its column order, ready to paste. */
export function toSheetRow(n: number, r: PlaytestRow): string {
  const cells = [
    String(n),
    r.at.slice(0, 10),
    r.town,
    String(r.players),
    r.bots ? 'yes' : 'no',
    `${r.stopsMade} / ${r.stopsTotal}`,
    `${r.pct}%`,
    clock(r.timeLeftS),
    finesText(r.fines),
    stuckText(r),
    r.notes.replace(/\|/g, '/'),
  ];
  return `| ${cells.join(' | ')} |`;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every saved playtest as CSV, for a spreadsheet. */
export function toCsv(rows: readonly PlaytestRow[]): string {
  const head = [
    'date',
    'town',
    'players',
    'bots',
    'stops_made',
    'stops_total',
    'pct',
    'time_left_s',
    'fines',
    'no_shows',
    'slowest_stop',
    'slowest_stop_s',
    'longest_answer',
    'longest_answer_s',
    'notes',
  ];
  const lines = rows.map((r) =>
    [
      r.at,
      r.town,
      r.players,
      r.bots ? 'yes' : 'no',
      r.stopsMade,
      r.stopsTotal,
      r.pct,
      r.timeLeftS ?? '',
      finesText(r.fines),
      r.noShows,
      r.slowestStop?.label ?? '',
      r.slowestStop?.seconds ?? '',
      r.longestTalk?.decider ?? '',
      r.longestTalk?.seconds ?? '',
      r.notes,
    ]
      .map(csvCell)
      .join(','),
  );
  return [head.join(','), ...lines].join('\n');
}
