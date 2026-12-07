import { readSetting, writeSetting } from '../../../lib/storage';

// The leaderboard, ranked by "par": a room's score divided by the best its town allows, so a
// small town and a big one compare fairly (plan, section 3). Kept in this browser for now;
// Luke's L21 stores the same entries on the server.

const KEY = 'truck-town:runs';
const MAX = 200;

export interface RunEntry {
  id: string;
  optionId: string;
  /** The room's name or code. */
  team: string;
  rdi: number;
  parShare: number;
  at: number;
  modelVersion: string;
}

export function readRuns(): RunEntry[] {
  try {
    const runs = JSON.parse(readSetting(KEY) ?? '[]') as RunEntry[];
    return Array.isArray(runs) ? runs : [];
  } catch {
    return [];
  }
}

/** Saves a run once: saving the same id again changes nothing. */
export function saveRun(entry: RunEntry): RunEntry[] {
  const runs = readRuns();
  if (runs.some((r) => r.id === entry.id)) return runs;
  const next = [...runs, entry].slice(-MAX);
  writeSetting(KEY, JSON.stringify(next));
  return next;
}

/** Best first. Ties go to the earlier run. */
export function ranked(runs: readonly RunEntry[], optionId?: string): RunEntry[] {
  return runs
    .filter((r) => !optionId || r.optionId === optionId)
    .sort((a, b) => b.parShare - a.parShare || a.at - b.at);
}

/** 1-based place of a run, or null when it is not on the board. */
export function placeOf(runs: readonly RunEntry[], id: string, optionId?: string): number | null {
  const i = ranked(runs, optionId).findIndex((r) => r.id === id);
  return i < 0 ? null : i + 1;
}
