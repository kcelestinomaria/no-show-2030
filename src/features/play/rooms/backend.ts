import { useCallback, useEffect, useMemo, useState } from 'react';
import { joinLive, type LiveOptions, type LiveRoom } from '../../../lib/live';
import { supabaseRooms, type RoomsApi } from '../../../lib/rooms';
import { leaderboard } from '../../../lib/scores';
import { getSupabase } from '../../../lib/supabase';
import { usePlayer, type UsePlayer } from '../../../lib/usePlayer';
import { localRooms } from './local';
import { readRuns, ranked } from './leaderboard';
import { localLive } from './localLive';
import { getPlayer, setPlayerName } from './player';

// Which backend the rooms use. With Supabase configured (.env.local), Luke's rooms API,
// live channel and sign-in. Without it, the same interfaces in this browser only, so the
// game still runs, and several windows can still play a room together.

export interface Me {
  id: string;
  nickname: string;
}

export function roomsApi(me: Me | null): RoomsApi {
  const client = getSupabase();
  return client ? supabaseRooms(client) : localRooms(me);
}

export function liveRoom(options: LiveOptions): LiveRoom {
  const client = getSupabase();
  return client ? joinLive(client, options) : localLive(options);
}

const held = new Map<string, { live: LiveRoom; users: number }>();

/**
 * A room's live channel while a screen shows it: joined on first use, left when the last
 * screen using it goes (a moment later, so a remount keeps the same channel).
 */
export function useLiveRoom(
  options: LiveOptions | null,
  make: (options: LiveOptions) => LiveRoom = liveRoom,
): LiveRoom | null {
  const key = options ? JSON.stringify([options.roomId, options.hostId, options.me]) : '';
  const live = useMemo(() => {
    if (!options) return null;
    let h = held.get(key);
    if (!h) {
      h = { live: make(options), users: 0 };
      held.set(key, h);
    }
    return h.live;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = held.get(key);
    if (!h) return;
    h.users += 1;
    return () => {
      h.users -= 1;
      setTimeout(() => {
        if (h.users > 0 || held.get(key) !== h) return;
        held.delete(key);
        h.live.close();
      }, 0);
    };
  }, [key]);
  return live;
}

/** One row of a leaderboard, from the server online or this browser offline. */
export interface BoardRow {
  id: string;
  team: string;
  parShare: number;
}

/** The best runs in a town. */
export async function bestRuns(town: string, limit = 5): Promise<BoardRow[]> {
  const client = getSupabase();
  if (!client)
    return ranked(readRuns(), town)
      .slice(0, limit)
      .map((r) => ({ id: r.id, team: r.team, parShare: r.parShare }));
  const rows = await leaderboard(client, { town, limit });
  return rows.map((r) => ({
    id: r.runId,
    team: r.roomCode ? `Room ${r.roomCode}` : r.players.map((p) => p.nickname).join(', ') || 'Solo',
    parShare: r.parShare,
  }));
}

/** Where a saved run placed in its town, from the server. */
export async function placeOnServer(
  town: string,
  runId: string,
): Promise<{ n: number; of: number } | undefined> {
  const client = getSupabase();
  if (!client) return undefined;
  const rows = await leaderboard(client, { town, limit: 200 });
  const i = rows.findIndex((r) => r.runId === runId);
  return i < 0 ? undefined : { n: i + 1, of: rows.length };
}

export interface Identity {
  /** Signed in (online) or named (offline). Null until then. */
  me: Me | null;
  online: boolean;
  /** Luke's account state, for the username form. */
  account: UsePlayer;
  /** Offline only: the nickname typed so far. */
  localName: string;
  setLocalName: (name: string) => void;
}

/** Who is playing: Luke's signed-in player online, a per-tab id and a nickname offline. */
export function useIdentity(): Identity {
  const account = usePlayer();
  const online = account.state.status !== 'offline';
  const [local, setLocal] = useState(getPlayer);
  const setLocalName = useCallback((name: string) => setLocal(setPlayerName(name)), []);
  const me: Me | null = online
    ? account.state.status === 'ready'
      ? { id: account.state.player.id, nickname: account.state.player.nickname }
      : null
    : local.name.trim()
      ? { id: local.id, nickname: local.name.trim() }
      : null;
  return { me, online, account, localName: local.name, setLocalName };
}
