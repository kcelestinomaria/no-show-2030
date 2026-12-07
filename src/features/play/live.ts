import type { Infraction } from '../../model';
import type { Decision } from './Drive';
import type { GameState } from './engine';

// What the driving screen shares with the room's other screens. It travels over Luke's live
// channel (src/lib/live.ts) as `state` messages, which only the host may send: the host
// drives. The truck itself moves in `truck` messages (4 a second); the other screens move
// the traffic themselves between snapshots.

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
  roomId: string;
  optionId: string;
  /** The run the event log is written to. Null when nothing is saved. */
  runId: string | null;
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
  /** For the 📺 button: the code the big screen opens with. */
  presentCode: string;
  publish(snap: Omit<Snapshot, 'roomId' | 'runId' | 'seq'>): void;
  onAnswer(cb: (a: RemoteAnswer) => void): () => void;
}
