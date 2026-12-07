import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { leaderboard, requestScore, ScoreError, toEntry } from './scores';

const row = {
  run_id: 'r1',
  town: 'better-freight-utilisation',
  room_id: null,
  room_code: 'ABCDEF',
  players: [{ seat: 'scania', nickname: 'Ada' }],
  finished_at: '2026-12-07T10:00:00Z',
  model_version: 'rdi-1.0.0',
  rdi: '40.000',
  par: '50.000',
  par_share: '0.8000',
  gap: '-0.1000',
  overall_rank: '1',
  town_rank: '1',
};

describe('requestScore', () => {
  it('asks the score-run function and returns the saved score', async () => {
    const invoke = vi.fn(async () => ({
      data: { run_id: 'r1', model_version: 'rdi-1.0.0', score: { rdi: 40 } },
      error: null,
    }));
    const client = { functions: { invoke } } as unknown as SupabaseClient;
    expect(await requestScore(client, 'r1')).toMatchObject({ runId: 'r1', score: { rdi: 40 } });
    expect(invoke).toHaveBeenCalledWith('score-run', { body: { runId: 'r1' } });
  });

  it('passes on why the server refused', async () => {
    const context = new Response(JSON.stringify({ error: 'not-finished' }), { status: 409 });
    const client = {
      functions: { invoke: async () => ({ data: null, error: { context } }) },
    } as unknown as SupabaseClient;
    await expect(requestScore(client, 'r1')).rejects.toMatchObject({ code: 'not-finished' });
  });

  it('reports anything else as a failure', async () => {
    const client = {
      functions: { invoke: async () => ({ data: null, error: new Error('offline') }) },
    } as unknown as SupabaseClient;
    await expect(requestScore(client, 'r1')).rejects.toBeInstanceOf(ScoreError);
  });
});

describe('leaderboard', () => {
  it('turns database numbers into numbers', () => {
    expect(toEntry(row)).toMatchObject({ rdi: 40, parShare: 0.8, gap: -0.1, overallRank: 1 });
  });

  it('filters by town and keeps one model version', async () => {
    const eq = vi.fn();
    const rows = [row, { ...row, run_id: 'old', model_version: 'rdi-0.9.0' }];
    const query = {
      select: () => query,
      eq: (...args: unknown[]) => (eq(...args), query),
      order: () => query,
      limit: () => query,
      returns: async () => ({ data: rows, error: null }),
    };
    const client = { from: () => query } as unknown as SupabaseClient;
    const entries = await leaderboard(client, { town: 'better-freight-utilisation' });
    expect(eq).toHaveBeenCalledWith('town', 'better-freight-utilisation');
    expect(entries.map((e) => e.runId)).toEqual(['r1']);
  });
});
