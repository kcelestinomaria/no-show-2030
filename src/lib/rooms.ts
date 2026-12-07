// The rooms API (L18): create a room, browse or join by code, claim a seat, start,
// end, reconnect. See docs/rooms-api.md.
//
// Two implementations share one interface:
//   * supabaseRooms(client): the real one. The rules live in the database
//     (supabase/migrations/*_rooms_api.sql), so they hold for every caller.
//   * memoryRooms(store, player): an in-browser copy with the same rules, for building
//     screens and tests without a backend. Several players can share one store.
import type { SupabaseClient } from '@supabase/supabase-js';
import { options } from '../content/options';
import { buildContext } from '../model';
import { seatsOf } from '../model/bots';

export type RoomStatus = 'open' | 'playing' | 'finished' | 'closed';

export interface SeatView {
  /** The company id, such as 'hauliers'. Position 0 is always 'scania', the driver. */
  key: string;
  position: number;
  playerId: string | null;
  nickname: string | null;
}

export interface RoomView {
  id: string;
  code: string;
  /** The strategy id, such as 'better-freight-utilisation'. */
  town: string;
  status: RoomStatus;
  hostId: string;
  hostName: string;
  createdAt: string;
  seats: SeatView[];
}

export type RoomErrorCode =
  | 'signed-out'
  | 'unknown-town'
  | 'too-many-rooms'
  | 'not-found'
  | 'unknown-seat'
  | 'seat-taken'
  | 'not-open'
  | 'not-host'
  | 'failed';

const MESSAGES: Record<RoomErrorCode, string> = {
  'signed-out': 'Pick a username first.',
  'unknown-town': 'That town does not exist.',
  'too-many-rooms': 'You already host 3 rooms. End one first.',
  'not-found': 'No room has that code. Check it and try again.',
  'unknown-seat': 'That town has no such seat.',
  'seat-taken': 'Someone else just took that seat. Pick another.',
  'not-open': 'This room has started, so its seats are fixed.',
  'not-host': 'Only the host can do that.',
  failed: 'Something went wrong. Check the connection and try again.',
};

/** An error with a code the screens can switch on, and a message they can show. */
export class RoomError extends Error {
  constructor(
    readonly code: RoomErrorCode,
    message = MESSAGES[code],
  ) {
    super(message);
    this.name = 'RoomError';
  }
}

export interface RoomsApi {
  /** Opens a room for a town. The caller is the host; they still pick a seat. */
  createRoom(town: string): Promise<RoomView>;
  /** Rooms still in their lobby, newest first. */
  listOpenRooms(): Promise<RoomView[]>;
  /** Finds a room by the code people read out. Forgives case, spaces and dashes. */
  findRoom(code: string): Promise<RoomView>;
  getRoom(roomId: string): Promise<RoomView>;
  /** Takes a seat, or moves to it. Claiming your own seat again is how you reconnect. */
  claimSeat(roomId: string, seat: string): Promise<RoomView>;
  /** Gives up your seat. During a game, a bot takes over. */
  leaveSeat(roomId: string): Promise<void>;
  /** Host only. Creates the run that decisions are logged to. Empty seats become bots. */
  startRoom(roomId: string, clockAllowedS?: number): Promise<{ runId: string }>;
  /** Host only. Finishes a game (to be scored, L20), or closes a lobby. */
  endRoom(roomId: string, clockUsedS?: number): Promise<void>;
  /** The open or running room you host or sit in, to put you back after a reload. */
  myRoom(): Promise<RoomView | null>;
  /** Call about once a minute while a room is on screen, so it is not cleaned up. */
  keepAlive(roomId: string): Promise<void>;
  /**
   * Calls `onChange` with the room now and whenever it or its seats change (null once
   * it is gone). Returns a function that stops watching.
   */
  watchRoom(roomId: string, onChange: (room: RoomView | null) => void): () => void;
}

/** Room codes leave out look-alikes (0, O, 1, I). */
export const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;

export function normaliseCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Each town's seats, Scania first. The database holds the same list. */
export function seatsForTown(town: string): string[] | null {
  const option = options.find((o) => o.id === town);
  return option ? seatsOf(buildContext(option)) : null;
}

// Supabase ----------------------------------------------------------------------------

interface RoomRow {
  id: string;
  code: string;
  option_id: string;
  status: RoomStatus;
  host_id: string;
  created_at: string;
  host: { nickname: string } | null;
  seats: {
    seat_key: string;
    position: number;
    user_id: string | null;
    player: { nickname: string } | null;
  }[];
}

const ROOM_SELECT =
  'id, code, option_id, status, host_id, created_at, host:profiles(nickname), ' +
  'seats(seat_key, position, user_id, player:profiles(nickname))';

function toView(row: RoomRow): RoomView {
  return {
    id: row.id,
    code: row.code,
    town: row.option_id,
    status: row.status,
    hostId: row.host_id,
    hostName: row.host?.nickname ?? '',
    createdAt: row.created_at,
    seats: [...row.seats]
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        key: s.seat_key,
        position: s.position,
        playerId: s.user_id,
        nickname: s.player?.nickname ?? null,
      })),
  };
}

const CODES = new Set<string>(Object.keys(MESSAGES));

/** Turns a database or network error into a RoomError. */
export function toRoomError(error: { message?: string } | null | undefined): RoomError {
  const code = error?.message ?? '';
  return CODES.has(code) ? new RoomError(code as RoomErrorCode) : new RoomError('failed');
}

export function supabaseRooms(client: SupabaseClient): RoomsApi {
  async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw toRoomError(error);
    return data as T;
  }

  async function getRoom(roomId: string): Promise<RoomView> {
    const { data, error } = await client
      .from('rooms')
      .select(ROOM_SELECT)
      .eq('id', roomId)
      .maybeSingle<RoomRow>();
    if (error) throw toRoomError(error);
    if (!data) throw new RoomError('not-found');
    return toView(data);
  }

  return {
    async createRoom(town) {
      const row = await rpc<{ id: string }>('create_room', { town });
      return getRoom(row.id);
    },

    async listOpenRooms() {
      const { data, error } = await client
        .from('rooms')
        .select(ROOM_SELECT)
        .eq('status', 'open')
        .order('created_at', { ascending: false })
        .limit(50)
        .returns<RoomRow[]>();
      if (error) throw toRoomError(error);
      return data.map(toView);
    },

    async findRoom(raw) {
      const code = normaliseCode(raw);
      if (!ROOM_CODE.test(code)) throw new RoomError('not-found');
      const { data, error } = await client
        .from('rooms')
        .select(ROOM_SELECT)
        .eq('code', code)
        .maybeSingle<RoomRow>();
      if (error) throw toRoomError(error);
      if (!data) throw new RoomError('not-found');
      return toView(data);
    },

    getRoom,

    async claimSeat(roomId, seat) {
      await rpc('claim_seat', { room_id: roomId, seat });
      return getRoom(roomId);
    },

    async leaveSeat(roomId) {
      await rpc('leave_seat', { room_id: roomId });
    },

    async startRoom(roomId, clockAllowedS) {
      const run = await rpc<{ id: string }>('start_room', {
        room_id: roomId,
        clock_allowed_s: clockAllowedS ?? null,
      });
      return { runId: run.id };
    },

    async endRoom(roomId, clockUsedS) {
      await rpc('end_room', { room_id: roomId, clock_used_s: clockUsedS ?? null });
    },

    async myRoom() {
      const rows = await rpc<{ id: string }[]>('my_room');
      return rows.length ? getRoom(rows[0].id) : null;
    },

    async keepAlive(roomId) {
      await rpc('touch_room', { room_id: roomId });
    },

    watchRoom(roomId, onChange) {
      let live = true;
      const refresh = () =>
        getRoom(roomId).then(
          (room) => live && onChange(room),
          (error: unknown) => {
            if (live && error instanceof RoomError && error.code === 'not-found') onChange(null);
          },
        );
      const channel = client
        .channel(`room:${roomId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'seats', filter: `room_id=eq.${roomId}` },
          () => void refresh(),
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
          () => void refresh(),
        )
        .subscribe((status) => {
          // Catch up on anything that changed before the subscription was ready.
          if (status === 'SUBSCRIBED') void refresh();
        });
      return () => {
        live = false;
        void client.removeChannel(channel);
      };
    },
  };
}

// In memory -----------------------------------------------------------------------------

export interface MemoryPlayer {
  id: string;
  nickname: string;
}

interface MemoryRoom extends RoomView {
  lastActiveAt: number;
}

/** Shared state for memoryRooms(). Give two players the same store to try a lobby. */
export interface MemoryStore {
  rooms: Map<string, MemoryRoom>;
  listeners: Map<string, Set<(room: RoomView | null) => void>>;
  runs: number;
}

export function createMemoryStore(): MemoryStore {
  return { rooms: new Map(), listeners: new Map(), runs: 0 };
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function view(room: MemoryRoom): RoomView {
  return {
    id: room.id,
    code: room.code,
    town: room.town,
    status: room.status,
    hostId: room.hostId,
    hostName: room.hostName,
    createdAt: room.createdAt,
    seats: room.seats.map((s) => ({ ...s })),
  };
}

/**
 * The rooms API without a backend, following the same rules as the database. For
 * building the lobby screens and for tests. Nothing is saved.
 */
export function memoryRooms(store: MemoryStore, player: MemoryPlayer | null): RoomsApi {
  const me = () => {
    if (!player) throw new RoomError('signed-out');
    return player;
  };

  const find = (roomId: string) => {
    const room = store.rooms.get(roomId);
    if (!room) throw new RoomError('not-found');
    return room;
  };

  const changed = (room: MemoryRoom) => {
    room.lastActiveAt = Date.now();
    for (const listener of store.listeners.get(room.id) ?? []) listener(view(room));
  };

  const newCode = () => {
    const taken = new Set([...store.rooms.values()].map((r) => r.code));
    for (;;) {
      const code = Array.from(
        { length: 6 },
        () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)],
      ).join('');
      if (!taken.has(code)) return code;
    }
  };

  const active = (r: RoomView) => r.status === 'open' || r.status === 'playing';

  return {
    async createRoom(town) {
      const host = me();
      const seats = seatsForTown(town);
      if (!seats) throw new RoomError('unknown-town');
      const hosting = [...store.rooms.values()].filter((r) => r.hostId === host.id && active(r));
      if (hosting.length >= 3) throw new RoomError('too-many-rooms');
      const code = newCode();
      const room: MemoryRoom = {
        id: `room-${code}`,
        code,
        town,
        status: 'open',
        hostId: host.id,
        hostName: host.nickname,
        createdAt: new Date(Date.now() + store.rooms.size).toISOString(),
        seats: seats.map((key, position) => ({ key, position, playerId: null, nickname: null })),
        lastActiveAt: Date.now(),
      };
      store.rooms.set(room.id, room);
      return view(room);
    },

    async listOpenRooms() {
      me();
      return [...store.rooms.values()]
        .filter((r) => r.status === 'open')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(view);
    },

    async findRoom(raw) {
      me();
      const code = normaliseCode(raw);
      const room = [...store.rooms.values()].find((r) => r.code === code);
      if (!room) throw new RoomError('not-found');
      return view(room);
    },

    async getRoom(roomId) {
      me();
      return view(find(roomId));
    },

    async claimSeat(roomId, key) {
      const { id, nickname } = me();
      const room = find(roomId);
      const seat = room.seats.find((s) => s.key === key);
      if (seat?.playerId === id) {
        changed(room);
        return view(room);
      }
      if (room.status !== 'open') throw new RoomError('not-open');
      if (!seat) throw new RoomError('unknown-seat');
      if (seat.playerId) throw new RoomError('seat-taken');
      // Stand up from any other seat in this room or in another open room.
      for (const other of store.rooms.values()) {
        if (other.id !== room.id && other.status !== 'open') continue;
        const held = other.seats.find((s) => s.playerId === id);
        if (!held) continue;
        Object.assign(held, { playerId: null, nickname: null });
        if (other.id !== room.id) changed(other);
      }
      Object.assign(seat, { playerId: id, nickname });
      changed(room);
      return view(room);
    },

    async leaveSeat(roomId) {
      const { id } = me();
      const room = find(roomId);
      const held = room.seats.find((s) => s.playerId === id);
      if (held) Object.assign(held, { playerId: null, nickname: null });
      changed(room);
    },

    async startRoom(roomId) {
      const { id } = me();
      const room = find(roomId);
      if (room.hostId !== id) throw new RoomError('not-host');
      if (room.status !== 'open') throw new RoomError('not-open');
      room.status = 'playing';
      changed(room);
      store.runs += 1;
      return { runId: `run-${store.runs}` };
    },

    async endRoom(roomId) {
      const { id } = me();
      const room = find(roomId);
      if (room.hostId !== id) throw new RoomError('not-host');
      if (room.status === 'playing') room.status = 'finished';
      else if (room.status === 'open') room.status = 'closed';
      changed(room);
    },

    async myRoom() {
      const { id } = me();
      const mine = [...store.rooms.values()]
        .filter((r) => active(r) && (r.hostId === id || r.seats.some((s) => s.playerId === id)))
        .sort((a, b) => b.lastActiveAt - a.lastActiveAt);
      return mine.length ? view(mine[0]) : null;
    },

    async keepAlive(roomId) {
      const room = store.rooms.get(roomId);
      if (room) room.lastActiveAt = Date.now();
    },

    watchRoom(roomId, onChange) {
      const listeners = store.listeners.get(roomId) ?? new Set();
      store.listeners.set(roomId, listeners);
      listeners.add(onChange);
      let live = true;
      queueMicrotask(() => {
        if (!live) return;
        const room = store.rooms.get(roomId);
        onChange(room ? view(room) : null);
      });
      return () => {
        live = false;
        listeners.delete(onChange);
      };
    },
  };
}
