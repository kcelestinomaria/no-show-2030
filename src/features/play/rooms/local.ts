import type { RemoteAnswer, Snapshot } from '../live';
import { makeCode, type ClaimResult, type Player, type Room, type RoomService } from './service';

// The local stand-in for Luke's backend: rooms live in localStorage and every tab of this
// browser hears every change through a BroadcastChannel. Good enough to build and demo the
// screens on one machine (open two windows). Not a server: two tabs claiming one seat in the
// same millisecond could both win here. The real backend does the claim in one transaction.

const KEY = 'truck-town:rooms';
const CHANNEL = 'truck-town';
/** A lobby nobody touched for this long is cleaned up. */
const STALE_MS = 3 * 60 * 60 * 1000;
/** A finished room stays visible for this long. */
const DONE_MS = 30 * 60 * 1000;

type Message =
  | { type: 'rooms' }
  | { type: 'snap'; code: string; snap: Snapshot }
  | { type: 'answer'; code: string; answer: RemoteAnswer };

type Listener = (m: Message) => void;

export interface Store {
  read(): Room[];
  write(rooms: Room[]): void;
}

const storageStore: Store = {
  read() {
    try {
      return JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as Room[];
    } catch {
      return [];
    }
  },
  write(rooms) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(rooms));
    } catch {
      /* Storage is blocked: the room lives only in this tab's memory. */
    }
  },
};

export function memoryStore(): Store {
  let rooms: Room[] = [];
  return {
    read: () => structuredClone(rooms),
    write: (r) => {
      rooms = structuredClone(r);
    },
  };
}

export function createLocalRooms(
  store: Store = storageStore,
  now: () => number = Date.now,
): RoomService {
  const listeners = new Set<Listener>();
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  // Another tab sent this; pass it to the listeners in this tab.
  if (channel)
    channel.onmessage = (e: MessageEvent<Message>) => listeners.forEach((l) => l(e.data));
  const send = (m: Message) => {
    listeners.forEach((l) => l(m));
    channel?.postMessage(m);
  };

  const fresh = (rooms: Room[]) =>
    rooms.filter((r) => {
      const age = now() - r.updatedAt;
      return r.status === 'done' ? age < DONE_MS : age < STALE_MS;
    });

  const read = () => fresh(store.read());

  /** Read, change one room, write: the whole change happens in one synchronous step. */
  const update = (code: string, change: (room: Room) => Room | null): Room | null => {
    const rooms = read();
    const i = rooms.findIndex((r) => r.code === code);
    if (i < 0) return null;
    const next = change(structuredClone(rooms[i]));
    if (!next) return null;
    next.updatedAt = now();
    rooms[i] = next;
    store.write(rooms);
    send({ type: 'rooms' });
    return next;
  };

  const on = (cb: Listener) => {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  };

  return {
    async list() {
      return read()
        .filter((r) => r.status === 'lobby')
        .sort((a, b) => b.createdAt - a.createdAt);
    },

    async get(code) {
      return read().find((r) => r.code === code) ?? null;
    },

    async create(optionId, seats, host) {
      const rooms = read();
      let code = makeCode();
      while (rooms.some((r) => r.code === code)) code = makeCode();
      const room: Room = {
        code,
        optionId,
        hostId: host.id,
        hostName: host.name,
        status: 'lobby',
        seats: seats.map((actorId) => ({
          actorId,
          playerId: null,
          playerName: null,
          ready: false,
        })),
        createdAt: now(),
        updatedAt: now(),
      };
      store.write([...rooms, room]);
      send({ type: 'rooms' });
      return room;
    },

    async claimSeat(code, actorId, player: Player): Promise<ClaimResult> {
      let reason: Exclude<ClaimResult, { ok: true }>['reason'] | null = null;
      const room = update(code, (r) => {
        const seat = r.seats.find((s) => s.actorId === actorId);
        if (!seat) {
          reason = 'no-seat';
          return null;
        }
        if (seat.playerId === player.id) return r;
        if (seat.playerId) {
          reason = 'taken';
          return null;
        }
        if (r.status !== 'lobby') {
          reason = 'started';
          return null;
        }
        for (const s of r.seats) {
          if (s.playerId === player.id)
            Object.assign(s, { playerId: null, playerName: null, ready: false });
        }
        Object.assign(seat, { playerId: player.id, playerName: player.name, ready: false });
        return r;
      });
      if (room) return { ok: true, room };
      return { ok: false, reason: reason ?? 'no-room' };
    },

    async leaveSeat(code, playerId) {
      return update(code, (r) => {
        for (const s of r.seats) {
          if (s.playerId === playerId)
            Object.assign(s, { playerId: null, playerName: null, ready: false });
        }
        return r;
      });
    },

    async setReady(code, playerId, ready) {
      return update(code, (r) => {
        const seat = r.seats.find((s) => s.playerId === playerId);
        if (!seat) return null;
        seat.ready = ready;
        return r;
      });
    },

    async start(code, playerId) {
      return update(code, (r) => {
        if (r.hostId !== playerId || r.status !== 'lobby') return null;
        if (!r.seats.find((s) => s.actorId === 'scania')?.playerId) return null;
        r.status = 'playing';
        return r;
      });
    },

    async finish(code) {
      update(code, (r) => ({ ...r, status: 'done' }));
    },

    watch(code, cb) {
      const push = () => cb(read().find((r) => r.code === code) ?? null);
      return on((m) => {
        if (m.type === 'rooms') push();
      });
    },

    watchList(cb) {
      return on((m) => {
        if (m.type === 'rooms')
          cb(
            read()
              .filter((r) => r.status === 'lobby')
              .sort((a, b) => b.createdAt - a.createdAt),
          );
      });
    },

    publish(code, snap) {
      send({ type: 'snap', code, snap });
    },

    watchGame(code, cb) {
      return on((m) => {
        if (m.type === 'snap' && m.code === code) cb(m.snap);
      });
    },

    answer(code, answer) {
      send({ type: 'answer', code, answer });
    },

    watchAnswers(code, cb) {
      return on((m) => {
        if (m.type === 'answer' && m.code === code) cb(m.answer);
      });
    },
  };
}

let shared: RoomService | null = null;

/** The room service this page uses. Swap the line inside for Luke's backend when it lands. */
export function rooms(): RoomService {
  shared ??= createLocalRooms();
  return shared;
}
