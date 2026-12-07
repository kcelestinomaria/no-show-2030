import { readSetting, writeSetting } from '../../../lib/storage';

// Who this screen is: a random id and a nickname, nothing else (plan, L17 and L23).
// The id is kept per tab (sessionStorage): a reload finds the same seat again, and two windows
// of one browser are two players. The nickname is remembered across tabs (localStorage).
// Luke's auth (L17) replaces the id with a signed-in guest id.

export interface Player {
  id: string;
  name: string;
}

const ID_KEY = 'truck-town:player-id';
const NAME_KEY = 'truck-town:player-name';

function randomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function tabId(): string {
  try {
    let id = window.sessionStorage.getItem(ID_KEY);
    if (!id) {
      id = randomId();
      window.sessionStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    // No session storage: one id for as long as the page is open.
    fallbackId ??= randomId();
    return fallbackId;
  }
}
let fallbackId: string | undefined;

export function getPlayer(): Player {
  return { id: tabId(), name: (readSetting(NAME_KEY) ?? '').trim() };
}

/** Saves what was typed. Returns it untrimmed, so a space can be typed between two names. */
export function setPlayerName(name: string): Player {
  const typed = name.slice(0, 24);
  writeSetting(NAME_KEY, typed);
  return { id: tabId(), name: typed };
}
