import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { cleanNickname, currentPlayer, deleteMyData, nicknameProblem, playAs } from './auth';

interface FakeOptions {
  user?: { id: string; is_anonymous?: boolean } | null;
  /** The nickname the database stores for the player. */
  stored?: string;
  signInError?: { code?: string; status?: number; message?: string };
  updateError?: { code?: string; message?: string };
}

/** Just enough of the Supabase client for auth.ts. */
function fakeClient({ user = null, stored = 'Ada', signInError, updateError }: FakeOptions = {}) {
  const row = (id: string, nickname = stored) => ({ id, nickname, role: 'player' });
  const signInAnonymously = vi.fn(async () =>
    signInError
      ? { data: { user: null, session: null }, error: signInError }
      : { data: { user: { id: 'new', is_anonymous: true }, session: {} }, error: null },
  );
  const update = vi.fn((values: { nickname: string }) => ({
    eq: () => ({
      select: () => ({
        single: async () =>
          updateError
            ? { data: null, error: updateError }
            : { data: row(user!.id, values.nickname), error: null },
      }),
    }),
  }));
  const client = {
    auth: {
      getSession: async () => ({ data: { session: user ? { user } : null } }),
      signInAnonymously,
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: () => ({
      select: () => ({
        eq: (_: string, id: string) => ({ single: async () => ({ data: row(id), error: null }) }),
      }),
      update,
    }),
  };
  return { client: client as unknown as SupabaseClient, signInAnonymously, update };
}

describe('cleanNickname and nicknameProblem', () => {
  it('trims and squeezes spaces, including unusual ones, like the database', () => {
    expect(cleanNickname('  Bo \t  Lee ')).toBe('Bo Lee');
  });

  it.each([
    ['', 'Type a username.'],
    ['a'.repeat(25), 'Use at most 24 characters.'],
    ['Bell\u0007', 'Use letters, numbers and spaces.'],
  ])('rejects %j', (name, message) => {
    expect(nicknameProblem(name)).toBe(message);
  });

  it('counts characters, not code units, so emoji names fit', () => {
    expect(nicknameProblem('🚚'.repeat(24))).toBeNull();
  });
});

describe('playAs', () => {
  it('signs a new player in as a guest with their username', async () => {
    const { client, signInAnonymously } = fakeClient({ stored: 'Ada' });
    const result = await playAs(client, '  Ada ');
    expect(signInAnonymously).toHaveBeenCalledWith({ options: { data: { nickname: 'Ada' } } });
    expect(result).toEqual({
      ok: true,
      player: { id: 'new', nickname: 'Ada', role: 'player', isGuest: true },
    });
  });

  it('says the name is taken when the database gave a guest name instead', async () => {
    const { client } = fakeClient({ stored: 'Guest 1A2B' });
    expect(await playAs(client, 'Ada')).toMatchObject({ ok: false, reason: 'taken' });
  });

  it('renames a player who is already signed in, without signing in again', async () => {
    const { client, signInAnonymously, update } = fakeClient({ user: { id: 'u1' } });
    const result = await playAs(client, 'Bo');
    expect(signInAnonymously).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith({ nickname: 'Bo' });
    expect(result).toMatchObject({ ok: true, player: { id: 'u1', nickname: 'Bo' } });
  });

  it('says the name is taken when a rename clashes', async () => {
    const { client } = fakeClient({ user: { id: 'u1' }, updateError: { code: '23505' } });
    expect(await playAs(client, 'Ada')).toMatchObject({ ok: false, reason: 'taken' });
  });

  it('explains the rate limit when a whole class joins from one network', async () => {
    const { client } = fakeClient({ signInError: { status: 429 } });
    expect(await playAs(client, 'Ada')).toMatchObject({ ok: false, reason: 'busy' });
  });

  it('checks the name before calling the server', async () => {
    const { client, signInAnonymously } = fakeClient();
    expect(await playAs(client, '   ')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(signInAnonymously).not.toHaveBeenCalled();
  });

  it('reports offline mode when there is no backend', async () => {
    expect(await playAs(null, 'Ada')).toMatchObject({ ok: false, reason: 'offline' });
  });
});

describe('currentPlayer', () => {
  it('is null when signed out or offline', async () => {
    expect(await currentPlayer(fakeClient().client)).toBeNull();
    expect(await currentPlayer(null)).toBeNull();
  });

  it('loads the signed-in player', async () => {
    const { client } = fakeClient({ user: { id: 'u1', is_anonymous: true }, stored: 'Cy' });
    expect(await currentPlayer(client)).toEqual({
      id: 'u1',
      nickname: 'Cy',
      role: 'player',
      isGuest: true,
    });
  });
});

describe('deleteMyData', () => {
  function client(error: { message: string } | null) {
    const signOut = vi.fn(async () => ({ error: null }));
    const rpc = vi.fn(async () => ({ data: null, error }));
    return { c: { rpc, auth: { signOut } } as unknown as SupabaseClient, rpc, signOut };
  }

  it('deletes the account on the server, then signs out', async () => {
    const { c, rpc, signOut } = client(null);
    expect(await deleteMyData(c)).toBe(true);
    expect(rpc).toHaveBeenCalledWith('delete_my_data');
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('stays signed in if the server could not delete', async () => {
    const { c, signOut } = client({ message: 'failed' });
    expect(await deleteMyData(c)).toBe(false);
    expect(signOut).not.toHaveBeenCalled();
  });
});
