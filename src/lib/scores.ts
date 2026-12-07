// Scores and leaderboards (L20, L21).
//
// After the host ends a game (endRoom), any player in the room calls requestScore(runId).
// The server scores the stored log with Celestine's model and saves it, so a player
// cannot change their score. Asking again returns the same saved score.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Score } from '../model';

export interface SavedScore {
  runId: string;
  modelVersion: string;
  /** The full scorecard, as scoreRun() returns it. */
  score: Score;
}

export type ScoreErrorCode =
  'signed-out' | 'not-found' | 'not-finished' | 'old-model' | 'unknown-town' | 'failed';

export class ScoreError extends Error {
  constructor(readonly code: ScoreErrorCode) {
    super(
      {
        'signed-out': 'Pick a username first.',
        'not-found': 'That game does not exist.',
        'not-finished': 'The game has not ended yet.',
        'old-model': 'This game was played with an older version of the score.',
        'unknown-town': 'That town does not exist.',
        failed: 'Could not get the score. Check the connection and try again.',
      }[code],
    );
    this.name = 'ScoreError';
  }
}

const KNOWN = new Set<string>([
  'signed-out',
  'not-found',
  'not-finished',
  'old-model',
  'unknown-town',
]);

interface ScoreRow {
  run_id: string;
  model_version: string;
  score: Score;
}

/** Asks the server to score a finished run, and returns the saved score. */
export async function requestScore(client: SupabaseClient, runId: string): Promise<SavedScore> {
  const { data, error } = await client.functions.invoke<ScoreRow>('score-run', {
    body: { runId },
  });
  if (error || !data) {
    let code = 'failed';
    const response = (error as { context?: Response } | null)?.context;
    if (response && typeof response.json === 'function') {
      code = await response.json().then(
        (body: { error?: string }) => body.error ?? 'failed',
        () => 'failed',
      );
    }
    throw new ScoreError(KNOWN.has(code) ? (code as ScoreErrorCode) : 'failed');
  }
  return { runId: data.run_id, modelVersion: data.model_version, score: data.score };
}

/** A run's saved score, or null if it has not been scored yet. */
export async function getScore(client: SupabaseClient, runId: string): Promise<SavedScore | null> {
  const { data, error } = await client
    .from('scores')
    .select('run_id, model_version, score')
    .eq('run_id', runId)
    .maybeSingle<ScoreRow>();
  if (error) throw new ScoreError('failed');
  return data ? { runId: data.run_id, modelVersion: data.model_version, score: data.score } : null;
}

export interface LeaderboardEntry {
  runId: string;
  town: string;
  roomId: string | null;
  roomCode: string | null;
  /** Who played which seat. Empty seats were bots and are not listed. */
  players: { seat: string; nickname: string }[];
  finishedAt: string | null;
  modelVersion: string;
  rdi: number;
  par: number;
  /** rdi / par, 0 to 1: what the leaderboard ranks on. */
  parShare: number;
  gap: number;
  overallRank: number;
  townRank: number;
}

interface LeaderboardRow {
  run_id: string;
  town: string;
  room_id: string | null;
  room_code: string | null;
  players: { seat: string; nickname: string }[];
  finished_at: string | null;
  model_version: string;
  rdi: number | string;
  par: number | string;
  par_share: number | string;
  gap: number | string;
  overall_rank: number | string;
  town_rank: number | string;
}

export function toEntry(row: LeaderboardRow): LeaderboardEntry {
  return {
    runId: row.run_id,
    town: row.town,
    roomId: row.room_id,
    roomCode: row.room_code,
    players: row.players ?? [],
    finishedAt: row.finished_at,
    modelVersion: row.model_version,
    rdi: Number(row.rdi),
    par: Number(row.par),
    parShare: Number(row.par_share),
    gap: Number(row.gap),
    overallRank: Number(row.overall_rank),
    townRank: Number(row.town_rank),
  };
}

export interface LeaderboardQuery {
  /** Only this town (strategy id), ranked within it. */
  town?: string;
  /** Only the runs of this room: its history. */
  roomId?: string;
  /** Model version to rank within. Defaults to the latest one with scores. */
  modelVersion?: string;
  limit?: number;
}

/**
 * The best runs by par share. With `town`, ranked within that town; with `roomId`, one
 * room's history (best first).
 */
export async function leaderboard(
  client: SupabaseClient,
  { town, roomId, modelVersion, limit = 20 }: LeaderboardQuery = {},
): Promise<LeaderboardEntry[]> {
  let query = client.from('leaderboard').select('*');
  if (town) query = query.eq('town', town);
  if (roomId) query = query.eq('room_id', roomId);
  if (modelVersion) query = query.eq('model_version', modelVersion);
  const { data, error } = await query
    .order('model_version', { ascending: false })
    .order('par_share', { ascending: false })
    .order('finished_at', { ascending: true })
    .limit(limit)
    .returns<LeaderboardRow[]>();
  if (error) throw new ScoreError('failed');
  const rows = data.map(toEntry);
  // Ranks only compare within one model version: keep the newest unless one was asked for.
  const version = modelVersion ?? rows[0]?.modelVersion;
  return rows.filter((r) => r.modelVersion === version);
}
