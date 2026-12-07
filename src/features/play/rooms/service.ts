import type { RemoteAnswer, Snapshot } from '../live';

// N16: the contract between the lobby screens and the backend. The screens only talk to a
// RoomService. Today it is the local stand-in (local.ts: one browser, tabs in sync). Luke's
// backend (L18, L19) implements the same interface, and the screens do not change.

export interface Player {
  id: string;
  name: string;
}

/** One seat in a room: Scania, or a company that decides. Seats = the roles in the strategy. */
export interface Seat {
  actorId: string;
  playerId: string | null;
  playerName: string | null;
  ready: boolean;
}

export type RoomStatus = 'lobby' | 'playing' | 'done';

export interface Room {
  /** Four letters, easy to read out loud. */
  code: string;
  optionId: string;
  hostId: string;
  hostName: string;
  status: RoomStatus;
  seats: Seat[];
  createdAt: number;
  updatedAt: number;
}

export type ClaimResult =
  { ok: true; room: Room } | { ok: false; reason: 'no-room' | 'taken' | 'started' | 'no-seat' };

export interface RoomService {
  /** Rooms still in the lobby, newest first. */
  list(): Promise<Room[]>;
  get(code: string): Promise<Room | null>;
  /** The seats come from the strategy, so the cap is the number of roles. */
  create(optionId: string, seats: string[], host: Player): Promise<Room>;
  /**
   * Claims a seat. Atomic on the server: two people cannot hold one seat. A player holds at
   * most one seat, so claiming another frees the first.
   */
  claimSeat(code: string, actorId: string, player: Player): Promise<ClaimResult>;
  leaveSeat(code: string, playerId: string): Promise<Room | null>;
  setReady(code: string, playerId: string, ready: boolean): Promise<Room | null>;
  /** Only the host can start, and only with someone in the Scania seat to drive. */
  start(code: string, playerId: string): Promise<Room | null>;
  finish(code: string): Promise<void>;

  watch(code: string, cb: (room: Room | null) => void): () => void;
  watchList(cb: (rooms: Room[]) => void): () => void;

  /** The game, while it runs. The driver publishes; everyone else watches. */
  publish(code: string, snap: Snapshot): void;
  watchGame(code: string, cb: (snap: Snapshot) => void): () => void;
  /** A company's answer from its own device, to the driver. */
  answer(code: string, a: RemoteAnswer): void;
  watchAnswers(code: string, cb: (a: RemoteAnswer) => void): () => void;
}

/** Letters that cannot be mistaken for each other when read out loud or off a screen. */
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function makeCode(random: () => number = Math.random): string {
  return Array.from(
    { length: 4 },
    () => CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)],
  ).join('');
}

/** Tidies what a person types as a room code. */
export function normaliseCode(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

export const seatOf = (room: Room, playerId: string): Seat | undefined =>
  room.seats.find((s) => s.playerId === playerId);

export const takenSeats = (room: Room): number => room.seats.filter((s) => s.playerId).length;
