// React state for the signed-in player (L17).
import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  currentPlayer,
  deleteMyData,
  markSeen,
  playAs,
  signOut,
  type Player,
  type PlayResult,
} from './auth';
import { getSupabase } from './supabase';

export type PlayerState =
  | { status: 'offline' }
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'ready'; player: Player };

export interface UsePlayer {
  state: PlayerState;
  /** Signs in with a username, or renames the signed-in player. */
  play: (name: string) => Promise<PlayResult>;
  signOut: () => Promise<void>;
  /** Deletes the account and its personal data, then signs out. False if it failed. */
  deleteMyData: () => Promise<boolean>;
}

export function usePlayer(client: SupabaseClient | null = getSupabase()): UsePlayer {
  const [state, setState] = useState<PlayerState>(
    client ? { status: 'loading' } : { status: 'offline' },
  );

  useEffect(() => {
    if (!client) return;
    let live = true;
    const refresh = () =>
      currentPlayer(client).then(
        (player) =>
          live && setState(player ? { status: 'ready', player } : { status: 'signed-out' }),
        () => live && setState({ status: 'signed-out' }),
      );
    void refresh().then(() => markSeen(client).catch(() => undefined));
    // Sign-in from another tab, sign-out, or an expired session.
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        // Supabase advises not to await its calls inside this callback.
        setTimeout(() => void refresh(), 0);
      }
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [client]);

  const play = useCallback(
    async (name: string) => {
      const result = await playAs(client, name);
      if (result.ok) {
        setState({ status: 'ready', player: result.player });
      } else if (result.reason === 'taken') {
        // Still signed in, under a guest name: show it while they pick another.
        const player = await currentPlayer(client);
        if (player) setState({ status: 'ready', player });
      }
      return result;
    },
    [client],
  );

  const leave = useCallback(async () => {
    await signOut(client);
    if (client) setState({ status: 'signed-out' });
  }, [client]);

  const forget = useCallback(async () => {
    const ok = await deleteMyData(client);
    if (ok) setState({ status: 'signed-out' });
    return ok;
  }, [client]);

  return { state, play, signOut: leave, deleteMyData: forget };
}
