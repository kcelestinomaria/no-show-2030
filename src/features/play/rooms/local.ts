import {
  normaliseCode,
  RoomError,
  seatsForTown,
  type MemoryPlayer,
  type RoomsApi,
  type RoomView,
} from '../../../lib/rooms';

// Rooms without a backend: Luke's rooms API (src/lib/rooms.ts), with the same rules as his
// memoryRooms, but kept in localStorage and announced over a BroadcastChannel, so several
// windows of one browser can play a room together. Used when Supabase is not configured.
// Not a server: two windows claiming one seat in the same instant could both win here.

const KEY = 'truck-town:rooms';
const CHANNEL = 'truck-town:rooms';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Lobbies idle this long are cleaned up, as on the server. */
const LOBBY_IDLE_MS = 2 * 60 * 60 * 1000;
const GAME_IDLE_MS = 6 * 60 * 60 * 1000;

interface Stored extends RoomView {
  lastActiveAt: number;
}

export interface LocalStore {
  read(): Stored[];
  write(rooms: Stored[]): void;
}

const storageStore: LocalStore = {
  read() {
    try {
      const rooms = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as Stored[];
      return Array.isArray(rooms) ? rooms : [];
    } catch {
      return [];
    }
  },
  write(rooms) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(rooms));
    } catch {
      /* Storage is blocked: nothing is shared between windows. */
    }
  },
};

/** A store in memory, for tests. */
export function memoryStore(): LocalStore {
  let rooms: Stored[] = [];
  return {
    read: () => structuredClone(rooms),
    write: (r) => {
      rooms = structuredClone(r);
    },
  };
}

const view = (stored: Stored): RoomView => {
  const room: Partial<Stored> = structuredClone(stored);
  delete room.lastActiveAt;
  return room as RoomView;
};
const active = (r: RoomView) => r.status === 'open' || r.status === 'playing';

/** Tells every window, this one included, that rooms changed. */
type Notify = { listen(cb: () => void): () => void; ping(): void };

function notifier(): Notify {
  const here = new Set<() => void>();
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
  if (channel) channel.onmessage = () => here.forEach((cb) => cb());
  return {
    listen(cb) {
      here.add(cb);
      return () => {
        here.delete(cb);
      };
    },
    ping() {
      here.forEach((cb) => cb());
      channel?.postMessage('rooms');
    },
  };
}

let sharedNotify: Notify | null = null;

export function localRooms(
  player: MemoryPlayer | null,
  store: LocalStore = storageStore,
  now: () => number = Date.now,
  notify: Notify = (sharedNotify ??= notifier()),
): RoomsApi {
  const me = () => {
    if (!player?.nickname) throw new RoomError('signed-out');
    return player;
  };

  const read = () =>
    store.read().filter((r) => {
      const idle = now() - r.lastActiveAt;
      if (r.status === 'open') return idle < LOBBY_IDLE_MS;
      if (r.status === 'playing') return idle < GAME_IDLE_MS;
      return idle < GAME_IDLE_MS;
    });

  /** Read, change one room, write: one synchronous step. */
  const update = (roomId: string, change: (room: Stored, all: Stored[]) => void): RoomView => {
    const rooms = read();
    const room = rooms.find((r) => r.id === roomId);
    if (!room) throw new RoomError('not-found');
    change(room, rooms);
    room.lastActiveAt = now();
    store.write(rooms);
    notify.ping();
    return view(room);
  };

  const newCode = (taken: Set<string>) => {
    for (;;) {
      const code = Array.from(
        { length: 6 },
        () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
      ).join('');
      if (!taken.has(code)) return code;
    }
  };

  const get = (roomId: string) => {
    const room = read().find((r) => r.id === roomId);
    if (!room) throw new RoomError('not-found');
    return view(room);
  };

  return {
    async createRoom(town) {
      const host = me();
      const seats = seatsForTown(town);
      if (!seats) throw new RoomError('unknown-town');
      const rooms = read();
      if (rooms.filter((r) => r.hostId === host.id && active(r)).length >= 3)
        throw new RoomError('too-many-rooms');
      const code = newCode(new Set(rooms.map((r) => r.code)));
      const room: Stored = {
        id: `room-${code}`,
        code,
        town,
        status: 'open',
        hostId: host.id,
        hostName: host.nickname,
        createdAt: new Date(now()).toISOString(),
        seats: seats.map((key, position) => ({ key, position, playerId: null, nickname: null })),
        lastActiveAt: now(),
      };
      store.write([...rooms, room]);
      notify.ping();
      return view(room);
    },

    async listOpenRooms() {
      me();
      return read()
        .filter((r) => r.status === 'open')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(view);
    },

    async findRoom(raw) {
      me();
      const code = normaliseCode(raw);
      const room = read().find((r) => r.code === code);
      if (!room) throw new RoomError('not-found');
      return view(room);
    },

    async getRoom(roomId) {
      me();
      return get(roomId);
    },

    async claimSeat(roomId, key) {
      const { id, nickname } = me();
      return update(roomId, (room, all) => {
        const seat = room.seats.find((s) => s.key === key);
        if (seat?.playerId === id) return;
        if (room.status !== 'open') throw new RoomError('not-open');
        if (!seat) throw new RoomError('unknown-seat');
        if (seat.playerId) throw new RoomError('seat-taken');
        for (const other of all) {
          if (other.id !== room.id && other.status !== 'open') continue;
          const held = other.seats.find((s) => s.playerId === id);
          if (held) Object.assign(held, { playerId: null, nickname: null });
        }
        Object.assign(seat, { playerId: id, nickname });
      });
    },

    async leaveSeat(roomId) {
      const { id } = me();
      update(roomId, (room) => {
        const held = room.seats.find((s) => s.playerId === id);
        if (held) Object.assign(held, { playerId: null, nickname: null });
      });
    },

    async startRoom(roomId) {
      const { id } = me();
      update(roomId, (room) => {
        if (room.hostId !== id) throw new RoomError('not-host');
        if (room.status !== 'open') throw new RoomError('not-open');
        room.status = 'playing';
      });
      return { runId: `local-run-${roomId}-${now()}` };
    },

    async endRoom(roomId) {
      const { id } = me();
      update(roomId, (room) => {
        if (room.hostId !== id) throw new RoomError('not-host');
        if (room.status === 'playing') room.status = 'finished';
        else if (room.status === 'open') room.status = 'closed';
      });
    },

    async myRoom() {
      const { id } = me();
      const mine = read()
        .filter((r) => active(r) && (r.hostId === id || r.seats.some((s) => s.playerId === id)))
        .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      return mine.length ? view(mine[0]) : null;
    },

    async keepAlive(roomId) {
      const rooms = read();
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      room.lastActiveAt = now();
      store.write(rooms);
    },

    watchRoom(roomId, onChange) {
      let live = true;
      const push = () => {
        if (!live) return;
        const room = read().find((r) => r.id === roomId);
        onChange(room ? view(room) : null);
      };
      const stop = notify.listen(push);
      queueMicrotask(push);
      return () => {
        live = false;
        stop();
      };
    },
  };
}

/** For tests: a notifier that only reaches this window. */
export function localNotifier(): Notify {
  const here = new Set<() => void>();
  return {
    listen(cb) {
      here.add(cb);
      return () => {
        here.delete(cb);
      };
    },
    ping: () => here.forEach((cb) => cb()),
  };
}
