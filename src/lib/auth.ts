// Guest sign-in with just a username (L17). See docs/decisions/0004-guest-sign-in.md.
//
// The browser signs in anonymously and Supabase keeps it signed in. The username is a
// label on that hidden id, unique ignoring case. A player keeps their name and scores
// on this browser until they sign out or clear it.
import type { SupabaseClient } from '@supabase/supabase-js';

export const NICKNAME_MAX = 24;

export interface Player {
  id: string;
  nickname: string;
  role: 'player' | 'admin';
  /** True for a username-only guest; false once the account has an email (later). */
  isGuest: boolean;
}

export type PlayResult =
  | { ok: true; player: Player }
  | { ok: false; reason: 'invalid' | 'taken' | 'offline' | 'busy' | 'error'; message: string };

const CONTROL = /\p{Cc}/u;

/** Trims and squeezes spaces, the same way the database stores names. */
export function cleanNickname(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

/** Why a name cannot be used, or null if it can. Expects a cleaned name. */
export function nicknameProblem(name: string): string | null {
  if (name.length === 0) return 'Type a username.';
  if ([...name].length > NICKNAME_MAX) return `Use at most ${NICKNAME_MAX} characters.`;
  if (CONTROL.test(name)) return 'Use letters, numbers and spaces.';
  return null;
}

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const PROFILE_COLUMNS = 'id, nickname, role';

interface ProfileRow {
  id: string;
  nickname: string;
  role: 'player' | 'admin';
}

async function loadPlayer(client: SupabaseClient, isGuest: boolean, id: string) {
  const { data, error } = await client
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', id)
    .single<ProfileRow>();
  if (error || !data) return null;
  return { ...data, isGuest };
}

/** The signed-in player, or null when signed out or offline. */
export async function currentPlayer(client: SupabaseClient | null): Promise<Player | null> {
  if (!client) return null;
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  return loadPlayer(client, user.is_anonymous ?? true, user.id);
}

function failure(error: { code?: string; status?: number; message?: string }): PlayResult {
  if (error.code === '23505') {
    return { ok: false, reason: 'taken', message: 'That username is taken. Try another.' };
  }
  if (error.status === 429 || error.code === 'over_request_rate_limit') {
    return {
      ok: false,
      reason: 'busy',
      message: 'Too many players joined from this network just now. Wait a minute and try again.',
    };
  }
  if (error.code === 'anonymous_provider_disabled') {
    return {
      ok: false,
      reason: 'error',
      message: 'Guest sign-in is turned off on the server. Ask the organiser to turn it on.',
    };
  }
  return {
    ok: false,
    reason: 'error',
    message: 'Could not sign in. Check the connection and retry.',
  };
}

/**
 * Plays as `rawName`. Signs this browser in as a guest the first time, and renames the
 * player after that. When the name is taken the player is still signed in (as a guest
 * name) and the result says so, so they can pick another.
 */
export async function playAs(client: SupabaseClient | null, rawName: string): Promise<PlayResult> {
  const nickname = cleanNickname(rawName);
  const problem = nicknameProblem(nickname);
  if (problem) return { ok: false, reason: 'invalid', message: problem };
  if (!client) {
    return { ok: false, reason: 'offline', message: 'Scores are not saved in offline mode.' };
  }

  const { data: sessionData } = await client.auth.getSession();
  const user = sessionData.session?.user;

  if (!user) {
    // First visit: the database gives the player this name, or a guest name if taken.
    const { data, error } = await client.auth.signInAnonymously({
      options: { data: { nickname } },
    });
    if (error || !data.user) return failure(error ?? {});
    const player = await loadPlayer(client, true, data.user.id);
    if (!player) return failure({});
    if (!sameName(player.nickname, nickname)) {
      return { ok: false, reason: 'taken', message: 'That username is taken. Try another.' };
    }
    return { ok: true, player };
  }

  const { data, error } = await client
    .from('profiles')
    .update({ nickname })
    .eq('id', user.id)
    .select(PROFILE_COLUMNS)
    .single<ProfileRow>();
  if (error || !data) return failure(error ?? {});
  return { ok: true, player: { ...data, isGuest: user.is_anonymous ?? true } };
}

/**
 * Signs out. A guest who signs out cannot get back to that account, so the game should
 * warn them first: their name and scores stay, but under an account nobody can open.
 */
export async function signOut(client: SupabaseClient | null): Promise<void> {
  await client?.auth.signOut();
}

/**
 * Deletes the player's account (L23): their username goes, their written reasons are
 * removed, and their decisions stay without anything pointing to them. Then signs out.
 * Returns false if it failed, in which case nothing was deleted.
 */
export async function deleteMyData(client: SupabaseClient | null): Promise<boolean> {
  if (!client) return false;
  const { error } = await client.rpc('delete_my_data');
  if (error) return false;
  await client.auth.signOut();
  return true;
}

/** Marks the player as active, so their account is not deleted as idle (L23). */
export async function markSeen(client: SupabaseClient | null): Promise<void> {
  await client?.rpc('i_am_here');
}
