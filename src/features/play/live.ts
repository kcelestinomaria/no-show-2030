import type { Infraction } from '../../model';
import type { Decision } from './Drive';
import type { GameState } from './engine';

// What one device tells the others while a room plays. The Scania seat's device runs the game
// and publishes snapshots; company seats send their answers back; the presenter only watches.
// Plain JSON, so Luke's realtime channel (L19) can carry it unchanged.

/** Who answers for a company: a bot, a person at the driver's screen, or a person on their own device. */
export type Who = 'bot' | 'here' | 'remote';

/** The negotiation, as other devices see it. */
export interface LiveAsk {
  rel: string;
  decider: string;
  /** offer: Scania is choosing. waiting: a company on its own device must answer. */
  phase: 'offer' | 'waiting' | 'deciding';
  share?: number;
  counter?: number;
}

export interface Snapshot {
  code: string;
  optionId: string;
  /** Increases with every snapshot, so an old one can be ignored. */
  seq: number;
  state: GameState;
  log: Decision[];
  infractions: Infraction[];
  ask: LiveAsk | null;
  /** The round is over. */
  finished: boolean;
  bots: boolean;
}

/** A company's answer from its own device. */
export interface RemoteAnswer {
  rel: string;
  kind: 'yes' | 'no' | 'counter';
  /** For a counter: the share Scania may keep. */
  counter?: number;
  why: string;
  /** Let the old relationship fade (only when saying yes to a changed one). */
  fade: boolean;
}

/** How the driving screen talks to the room. */
export interface LiveLink {
  code: string;
  publish(snap: Snapshot): void;
  onAnswer(cb: (a: RemoteAnswer) => void): () => void;
}
