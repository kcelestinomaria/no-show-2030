import type {
  LiveMessage,
  LiveOptions,
  LivePlayer,
  LiveRoom,
  LiveType,
  Received,
} from '../../../lib/live';

// Luke's live channel (src/lib/live.ts) without a backend: the same LiveRoom, carried over a
// BroadcastChannel so windows of one browser can play a room together. Same rules: only the
// host's clock and state messages count, and the truck is sent at most `truckHz` times a second.

type Wire =
  | { kind: 'game'; message: Received }
  | { kind: 'here'; player: LivePlayer; reply: boolean }
  | { kind: 'gone'; id: string };

const HOST_ONLY = new Set<LiveType>(['clock', 'state']);

export interface Transport {
  post(w: Wire): void;
  onWire(cb: (w: Wire) => void): void;
  close(): void;
}

function broadcast(roomId: string): Transport {
  if (typeof BroadcastChannel === 'undefined') {
    return { post: () => {}, onWire: () => {}, close: () => {} };
  }
  const channel = new BroadcastChannel(`truck-town:live:${roomId}`);
  return {
    post: (w) => channel.postMessage(w),
    onWire: (cb) => {
      channel.onmessage = (e: MessageEvent<Wire>) => cb(e.data);
    },
    close: () => channel.close(),
  };
}

export function localLive(
  options: LiveOptions,
  transport: Transport = broadcast(options.roomId),
  now: () => number = Date.now,
): LiveRoom {
  const listeners = new Map<LiveType, Set<(m: Received) => void>>();
  const presence = new Set<(players: LivePlayer[]) => void>();
  const others = new Map<string, LivePlayer>();
  const gap = 1000 / (options.truckHz ?? 4);
  let pendingTruck: { x: number; y: number; heading: number } | null = null;
  let lastTruck = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const member = options.me.seat !== null || options.me.id === options.hostId;

  const players = () => [...(member ? [options.me] : []), ...others.values()];
  const announcePresence = () => presence.forEach((l) => l(players()));

  const deliver = (m: Received) => {
    if (HOST_ONLY.has(m.type) && m.from !== options.hostId) return;
    for (const l of listeners.get(m.type) ?? []) l(m);
  };

  transport.onWire((w) => {
    if (w.kind === 'game') deliver(w.message);
    else if (w.kind === 'here') {
      others.set(w.player.id, w.player);
      announcePresence();
      if (w.reply && member) transport.post({ kind: 'here', player: options.me, reply: false });
    } else if (w.kind === 'gone') {
      others.delete(w.id);
      announcePresence();
    }
  });

  const send = (message: LiveMessage) =>
    transport.post({ kind: 'game', message: { ...message, from: options.me.id, sentAt: now() } });

  const flushTruck = () => {
    timer = null;
    if (!pendingTruck) return;
    lastTruck = now();
    send({ type: 'truck', ...pendingTruck });
    pendingTruck = null;
  };

  if (member) transport.post({ kind: 'here', player: options.me, reply: true });
  else transport.post({ kind: 'here', player: { ...options.me, seat: null }, reply: true });
  // A late screen asks the host for the game so far.
  if (options.me.id !== options.hostId) queueMicrotask(() => send({ type: 'sync' }));

  return {
    online: players,
    onPresence(listener) {
      presence.add(listener);
      return () => {
        presence.delete(listener);
      };
    },
    on(type, listener) {
      const set = listeners.get(type) ?? new Set();
      listeners.set(type, set);
      set.add(listener as (m: Received) => void);
      return () => {
        set.delete(listener as (m: Received) => void);
      };
    },
    send,
    sendTruck(position) {
      pendingTruck = position;
      if (timer) return;
      const wait = lastTruck + gap - now();
      if (wait <= 0) flushTruck();
      else timer = setTimeout(flushTruck, wait);
    },
    close() {
      if (timer) clearTimeout(timer);
      transport.post({ kind: 'gone', id: options.me.id });
      listeners.clear();
      presence.clear();
      transport.close();
    },
  };
}

/** For tests: transports that reach each other in this window. */
export function memoryTransports(): () => Transport {
  const all = new Set<(w: Wire) => void>();
  return () => {
    let mine: ((w: Wire) => void) | null = null;
    return {
      post: (w) => all.forEach((cb) => cb !== mine && cb(structuredClone(w))),
      onWire: (cb) => {
        mine = cb;
        all.add(cb);
      },
      close: () => {
        if (mine) all.delete(mine);
      },
    };
  };
}

/** Letters that cannot be mistaken for each other when read out loud or off a screen. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

/** A one-screen round's big-screen code: four letters, unlike a room's six. */
export function screenCode(random: () => number = Math.random): string {
  return Array.from(
    { length: 4 },
    () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)],
  ).join('');
}

export const SCREEN_CODE = /^[A-HJ-NP-Z]{4}$/;

/** The live channel a one-screen round shares with its big screen, in this browser only. */
export function screenLive(code: string, seat: string | null) {
  const hostId = `local-host-${code}`;
  return {
    roomId: `local-${code}`,
    hostId,
    me: seat
      ? { id: hostId, nickname: 'Scania', seat }
      : { id: `screen-${code}`, nickname: 'Big screen', seat: null },
  };
}
