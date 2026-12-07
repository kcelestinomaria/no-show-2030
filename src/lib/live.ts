// Live sync during a game (L19). See docs/live-sync.md.
//
// One channel per room carries:
//   * presence: who has the game open, and in which seat;
//   * the truck's position, from the driver, throttled (the free plan limits messages);
//   * offers and answers at each stop. Answers are also saved to the event log
//     (logDecision), which is what the score is built from;
//   * the clock. The host's screen is the only clock: it sends the time left every
//     second and on every pause, and the other screens show what it sends;
//   * catch-up: a screen that joins late asks for the current state, and the host
//     sends a snapshot.
// Only room members can send on a room's channel; any signed-in screen can watch it
// (the presenter view). The database enforces this (supabase/migrations/*_live.sql).
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { DecisionRecord, InfractionKind } from '../model';

export interface LivePlayer {
  id: string;
  nickname: string;
  /** Their seat, or null for a watcher (the presenter screen). */
  seat: string | null;
}

export interface TruckPosition {
  x: number;
  y: number;
  /** Radians. */
  heading: number;
}

export type LiveMessage =
  | ({ type: 'truck' } & TruckPosition)
  | { type: 'offer'; rel: string; decider: string; share?: number }
  | {
      type: 'answer';
      rel: string;
      decider: string;
      showedUp: boolean;
      faded?: boolean;
      seconds?: number;
      /** The company came back with this share for Scania instead (showedUp is false). */
      counter?: number;
      /** Their reason, in one sentence. */
      why?: string;
    }
  | { type: 'clock'; remainingS: number; running: boolean }
  | { type: 'state'; state: unknown }
  | { type: 'sync' };

export type LiveType = LiveMessage['type'];
type Of<T extends LiveType> = Extract<LiveMessage, { type: T }>;

/** A message as received: who sent it, and when (their clock, ms). */
export type Received<T extends LiveType = LiveType> = Of<T> & { from: string; sentAt: number };

export interface LiveRoom {
  /** Who has the game open now. */
  online(): LivePlayer[];
  onPresence(listener: (players: LivePlayer[]) => void): () => void;
  on<T extends LiveType>(type: T, listener: (message: Received<T>) => void): () => void;
  send(message: LiveMessage): void;
  /** Sends the truck's position at most `truckHz` times a second; extra calls are merged. */
  sendTruck(position: TruckPosition): void;
  close(): void;
}

export interface LiveOptions {
  roomId: string;
  me: LivePlayer;
  /** The room's host: the only screen whose clock and state messages count. */
  hostId: string;
  /** Truck updates per second. Default 4: smooth enough with interpolation, and within the free plan. */
  truckHz?: number;
}

/** Messages only the host may send. Others are dropped, whoever sends them. */
const HOST_ONLY = new Set<LiveType>(['clock', 'state']);

/** The shared logic: listeners, host-only messages, the truck throttle. */
function makeRoom(
  options: LiveOptions,
  transport: { send(message: LiveMessage & { from: string; sentAt: number }): void; close(): void },
  now: () => number = Date.now,
) {
  const listeners = new Map<LiveType, Set<(m: Received) => void>>();
  const presence = new Set<(players: LivePlayer[]) => void>();
  let players: LivePlayer[] = [];
  let pendingTruck: TruckPosition | null = null;
  let lastTruck = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const gap = 1000 / (options.truckHz ?? 4);

  const deliver = (message: Received) => {
    if (HOST_ONLY.has(message.type) && message.from !== options.hostId) return;
    for (const listener of listeners.get(message.type) ?? []) listener(message);
  };

  const send = (message: LiveMessage) =>
    transport.send({ ...message, from: options.me.id, sentAt: now() });

  const flushTruck = () => {
    timer = null;
    if (!pendingTruck) return;
    lastTruck = now();
    send({ type: 'truck', ...pendingTruck });
    pendingTruck = null;
  };

  const room: LiveRoom = {
    online: () => players,
    onPresence(listener) {
      presence.add(listener);
      return () => presence.delete(listener);
    },
    on(type, listener) {
      const set = listeners.get(type) ?? new Set();
      listeners.set(type, set);
      set.add(listener as (m: Received) => void);
      return () => set.delete(listener as (m: Received) => void);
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
      listeners.clear();
      presence.clear();
      transport.close();
    },
  };

  return {
    room,
    deliver,
    setPlayers(next: LivePlayer[]) {
      players = next;
      for (const listener of presence) listener(players);
    },
  };
}

// Supabase Realtime ----------------------------------------------------------------------

const isMessage = (m: unknown): m is Received =>
  typeof m === 'object' &&
  m !== null &&
  typeof (m as Received).type === 'string' &&
  typeof (m as Received).from === 'string';

/** Joins a room's live channel. Call close() when the game screen closes. */
export function joinLive(client: SupabaseClient, options: LiveOptions): LiveRoom {
  let channel: RealtimeChannel | null = null;
  const live = makeRoom(options, {
    send(message) {
      void channel?.send({ type: 'broadcast', event: 'game', payload: message });
    },
    close() {
      if (channel) void client.removeChannel(channel);
    },
  });

  channel = client.channel(`live:${options.roomId}`, {
    config: { private: true, presence: { key: options.me.id }, broadcast: { self: false } },
  });
  channel
    .on('broadcast', { event: 'game' }, ({ payload }) => {
      if (isMessage(payload)) live.deliver(payload);
    })
    .on('presence', { event: 'sync' }, () => {
      const state = channel!.presenceState<LivePlayer>();
      live.setPlayers(Object.values(state).map((entries) => entries[0]));
    })
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      // Watchers (no seat, not the host) are not members, so they are not listed.
      if (options.me.seat !== null || options.me.id === options.hostId) {
        void channel!.track(options.me);
      }
      // Ask the host for the current state, in case the game is already under way.
      if (options.me.id !== options.hostId) live.room.send({ type: 'sync' });
    });

  return live.room;
}

// In memory --------------------------------------------------------------------------------

/** A shared bus for memoryLive(): several screens on one bus see each other. */
export interface LiveBus {
  rooms: Map<string, Set<{ me: LivePlayer; deliver(m: Received): void; refresh(): void }>>;
}

export function createLiveBus(): LiveBus {
  return { rooms: new Map() };
}

/** The live channel without a backend, for building screens and tests. */
export function memoryLive(bus: LiveBus, options: LiveOptions, now?: () => number): LiveRoom {
  const members = bus.rooms.get(options.roomId) ?? new Set();
  bus.rooms.set(options.roomId, members);
  const everyone = () => [...members].map((m) => m.me);
  const refreshAll = () => members.forEach((m) => m.refresh());

  const entry = {
    me: options.me,
    deliver: (m: Received) => live.deliver(m),
    refresh: () => live.setPlayers(everyone()),
  };
  const live = makeRoom(
    options,
    {
      send(message) {
        for (const other of members) if (other !== entry) other.deliver(message);
      },
      close() {
        members.delete(entry);
        refreshAll();
      },
    },
    now,
  );
  members.add(entry);
  refreshAll();
  return live.room;
}

// The event log -----------------------------------------------------------------------------

/**
 * Saves an answer to the room's event log. This, not the live channel, is what the score
 * is built from (L20). The database checks the player holds the seat, or that the host
 * is answering for an empty (bot) seat.
 */
export async function logDecision(
  client: SupabaseClient,
  runId: string,
  atS: number,
  decision: DecisionRecord,
): Promise<boolean> {
  const { error } = await client.from('run_events').insert({
    run_id: runId,
    kind: 'decision',
    at_s: Math.max(0, Math.round(atS * 100) / 100),
    seat_key: decision.decider,
    payload: decision,
  });
  return !error;
}

/** Saves a driving fine, from the driver's screen (or the host's, if Scania is a bot). */
export async function logInfraction(
  client: SupabaseClient,
  runId: string,
  atS: number,
  kind: InfractionKind,
): Promise<boolean> {
  const { error } = await client.from('run_events').insert({
    run_id: runId,
    kind: 'infraction',
    at_s: Math.max(0, Math.round(atS * 100) / 100),
    seat_key: 'scania',
    payload: { kind },
  });
  return !error;
}

// The clock -------------------------------------------------------------------------------

export interface HostClock {
  start(): void;
  pause(): void;
  resume(): void;
  remainingS(): number;
  stop(): void;
}

/**
 * The single clock, on the host's screen. Sends the time left every second and at every
 * start or pause. Other screens listen with `live.on('clock', ...)`.
 */
export function hostClock(
  live: LiveRoom,
  allowedS: number,
  now: () => number = Date.now,
  every: (fn: () => void, ms: number) => () => void = (fn, ms) => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
): HostClock {
  let usedMs = 0;
  let runningSince: number | null = null;
  let cancel: (() => void) | null = null;

  const remainingS = () => {
    const used = usedMs + (runningSince === null ? 0 : now() - runningSince);
    return Math.max(0, Math.round((allowedS * 1000 - used) / 1000));
  };
  const announce = () =>
    live.send({ type: 'clock', remainingS: remainingS(), running: runningSince !== null });

  const clock: HostClock = {
    start() {
      usedMs = 0;
      runningSince = now();
      cancel?.();
      cancel = every(() => {
        announce();
        if (remainingS() === 0) clock.pause();
      }, 1000);
      announce();
    },
    pause() {
      if (runningSince === null) return;
      usedMs += now() - runningSince;
      runningSince = null;
      announce();
    },
    resume() {
      if (runningSince !== null || remainingS() === 0) return;
      runningSince = now();
      announce();
    },
    remainingS,
    stop() {
      clock.pause();
      cancel?.();
      cancel = null;
    },
  };
  return clock;
}
