import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  createMemoryStore,
  memoryRooms,
  normaliseCode,
  ROOM_CODE,
  RoomError,
  seatsForTown,
  supabaseRooms,
  toRoomError,
  type RoomView,
} from './rooms';

const town = 'better-freight-utilisation';
const ada = { id: 'ada', nickname: 'Ada' };
const bo = { id: 'bo', nickname: 'Bo' };
const cy = { id: 'cy', nickname: 'Cy' };

function lobby() {
  const store = createMemoryStore();
  return {
    store,
    ada: memoryRooms(store, ada),
    bo: memoryRooms(store, bo),
    cy: memoryRooms(store, cy),
  };
}

const code = (p: Promise<unknown>) =>
  p.then(
    () => 'no error',
    (e: unknown) => (e instanceof RoomError ? e.code : String(e)),
  );

describe('room codes and seats', () => {
  it('reads codes the way people type them', () => {
    expect(normaliseCode(' abc-def ')).toBe('ABCDEF');
  });

  it("lists each town's seats with Scania first", () => {
    expect(seatsForTown(town)).toEqual([
      'scania',
      'hauliers',
      'technology-providers',
      'freight-customers',
    ]);
    expect(seatsForTown('atlantis')).toBeNull();
  });
});

describe('memoryRooms, which follows the database rules', () => {
  it("opens a room with a readable code and the town's empty seats", async () => {
    const { ada } = lobby();
    const room = await ada.createRoom(town);
    expect(room.code).toMatch(ROOM_CODE);
    expect(room).toMatchObject({ status: 'open', hostId: 'ada', hostName: 'Ada' });
    expect(room.seats.map((s) => s.playerId)).toEqual([null, null, null, null]);
  });

  it('needs a username, a real town, and at most 3 rooms per host', async () => {
    const { store, ada } = lobby();
    expect(await code(memoryRooms(store, null).createRoom(town))).toBe('signed-out');
    expect(await code(ada.createRoom('atlantis'))).toBe('unknown-town');
    for (let i = 0; i < 3; i++) await ada.createRoom(town);
    expect(await code(ada.createRoom(town))).toBe('too-many-rooms');
  });

  it('gives a seat to one player only', async () => {
    const { ada, bo, cy } = lobby();
    const room = await ada.createRoom(town);
    await bo.claimSeat(room.id, 'hauliers');
    expect(await code(cy.claimSeat(room.id, 'hauliers'))).toBe('seat-taken');
    expect(await code(cy.claimSeat(room.id, 'pilots'))).toBe('unknown-seat');
    expect(await code(cy.claimSeat('nope', 'scania'))).toBe('not-found');
  });

  it('moves a player who picks another seat, in this room or another lobby', async () => {
    const { ada, bo, cy } = lobby();
    const first = await ada.createRoom(town);
    const second = await cy.createRoom(town);
    await bo.claimSeat(first.id, 'hauliers');
    const moved = await bo.claimSeat(first.id, 'scania');
    expect(moved.seats.filter((s) => s.playerId === 'bo').map((s) => s.key)).toEqual(['scania']);
    await bo.claimSeat(second.id, 'hauliers');
    expect((await bo.getRoom(first.id)).seats.some((s) => s.playerId === 'bo')).toBe(false);
  });

  it('lets only the host start and end, and fixes the seats once started', async () => {
    const { ada, bo, cy } = lobby();
    const room = await ada.createRoom(town);
    await bo.claimSeat(room.id, 'hauliers');
    expect(await code(bo.startRoom(room.id))).toBe('not-host');
    expect(await ada.startRoom(room.id)).toEqual({ runId: 'run-1' });
    expect(await code(ada.startRoom(room.id))).toBe('not-open');
    expect(await code(cy.claimSeat(room.id, 'scania'))).toBe('not-open');
    expect(await code(bo.endRoom(room.id))).toBe('not-host');
    await ada.endRoom(room.id);
    expect((await ada.getRoom(room.id)).status).toBe('finished');
  });

  it('puts a player back in their seat after a reload', async () => {
    const { ada, bo } = lobby();
    const room = await ada.createRoom(town);
    await bo.claimSeat(room.id, 'hauliers');
    await ada.startRoom(room.id);
    expect((await bo.myRoom())?.id).toBe(room.id);
    expect((await ada.myRoom())?.id).toBe(room.id);
    await expect(bo.claimSeat(room.id, 'hauliers')).resolves.toMatchObject({ id: room.id });
  });

  it('frees a seat when its player leaves', async () => {
    const { ada, bo } = lobby();
    const room = await ada.createRoom(town);
    await bo.claimSeat(room.id, 'hauliers');
    await bo.leaveSeat(room.id);
    expect((await ada.getRoom(room.id)).seats.every((s) => !s.playerId)).toBe(true);
    expect(await bo.myRoom()).toBeNull();
  });

  it('lists only rooms still in their lobby, and finds one by code', async () => {
    const { ada, bo } = lobby();
    const open = await ada.createRoom(town);
    const started = await ada.createRoom(town);
    await ada.startRoom(started.id);
    expect((await bo.listOpenRooms()).map((r) => r.id)).toEqual([open.id]);
    expect((await bo.findRoom(open.code.toLowerCase())).id).toBe(open.id);
    expect(await code(bo.findRoom('ZZZZZZ'))).toBe('not-found');
  });

  it('tells watchers about every seat change, until they stop', async () => {
    const { ada, bo } = lobby();
    const room = await ada.createRoom(town);
    const seen: (string | null)[] = [];
    const stop = ada.watchRoom(room.id, (r) => seen.push(r?.seats[1].nickname ?? null));
    await Promise.resolve();
    await bo.claimSeat(room.id, 'hauliers');
    stop();
    await bo.leaveSeat(room.id);
    expect(seen).toEqual([null, 'Bo']);
  });
});

describe('supabaseRooms', () => {
  const row = {
    id: 'r1',
    code: 'ABCDEF',
    option_id: town,
    status: 'open',
    host_id: 'ada',
    created_at: '2026-12-07T10:00:00Z',
    host: { nickname: 'Ada' },
    seats: [
      { seat_key: 'hauliers', position: 1, user_id: 'bo', player: { nickname: 'Bo' } },
      { seat_key: 'scania', position: 0, user_id: null, player: null },
    ],
  };

  function fake(rpcResult: { data?: unknown; error?: { message: string } | null }) {
    const rpc = vi.fn(async () => ({
      data: rpcResult.data ?? null,
      error: rpcResult.error ?? null,
    }));
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: async () => ({ data: row, error: null }),
    };
    const client = { rpc, from: () => query } as unknown as SupabaseClient;
    return { client, rpc };
  }

  it('turns database rows into rooms with seats in order', async () => {
    const { client } = fake({});
    const room: RoomView = await supabaseRooms(client).getRoom('r1');
    expect(room).toMatchObject({ code: 'ABCDEF', town, hostName: 'Ada' });
    expect(room.seats).toEqual([
      { key: 'scania', position: 0, playerId: null, nickname: null },
      { key: 'hauliers', position: 1, playerId: 'bo', nickname: 'Bo' },
    ]);
  });

  it('calls the database functions with their argument names', async () => {
    const { client, rpc } = fake({ data: { id: 'run-9' } });
    const api = supabaseRooms(client);
    await api.claimSeat('r1', 'scania');
    expect(rpc).toHaveBeenCalledWith('claim_seat', { room_id: 'r1', seat: 'scania' });
    expect(await api.startRoom('r1', 225)).toEqual({ runId: 'run-9' });
    expect(rpc).toHaveBeenCalledWith('start_room', { room_id: 'r1', clock_allowed_s: 225 });
  });

  it("turns the database's error codes into RoomErrors", async () => {
    const { client } = fake({ error: { message: 'seat-taken' } });
    expect(await code(supabaseRooms(client).claimSeat('r1', 'scania'))).toBe('seat-taken');
    expect(toRoomError({ message: 'permission denied for table rooms' }).code).toBe('failed');
  });

  it('does not look up a code that cannot exist', async () => {
    const { client } = fake({});
    expect(await code(supabaseRooms(client).findRoom('O0I1'))).toBe('not-found');
  });
});

describe('error codes', () => {
  it('cover every error the rooms API raises', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(import.meta.dirname, '../../supabase/migrations');
    const sql = readdirSync(dir)
      .filter((f) => f.endsWith('_rooms_api.sql'))
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n');
    const raised = [...sql.matchAll(/private\.fail\('([a-z-]+)'/g)].map((m) => m[1]);
    expect(raised.length).toBeGreaterThan(5);
    for (const c of raised) expect(toRoomError({ message: c }).code).toBe(c);
  });
});
