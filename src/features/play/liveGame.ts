import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logDecision, logInfraction, type LiveRoom, type TruckPosition } from '../../lib/live';
import type { DecisionRecord } from '../../model';
import type { Decision } from './Drive';
import type { LiveLink, RemoteAnswer, Snapshot, Who } from './live';

// The bridge between the driving screen and Luke's live channel, and the other side of it
// for the screens that watch. Kept small on the wire: the truck 4 times a second, a snapshot
// only when something that matters changes (and every few seconds), the clock every second.
// The event log, not the channel, is what the server scores.

/** Seconds between snapshots when nothing changes, so a quiet screen still catches up. */
const STATE_EVERY_MS = 3000;
const CLOCK_EVERY_MS = 1000;

/** A logged answer as the model and the event log hold it. */
export function toRecord(d: Decision): DecisionRecord {
  return {
    rel: d.rel,
    decider: d.seat ?? d.decider,
    showedUp: d.outcome === 'showed-up',
    share: d.share,
    seconds: d.seconds,
    faded: d.faded !== undefined,
    why: d.why || undefined,
  };
}

/** Is this a run the server keeps? Local runs are not saved anywhere. */
export const savedRun = (runId: string | null): runId is string =>
  !!runId && !runId.startsWith('local-');

export interface DriverLinkOptions {
  live: LiveRoom;
  roomId: string;
  /** The code the 📺 big screen opens with. */
  presentCode: string;
  runId: string | null;
  client: SupabaseClient | null;
  /** Who answers for each seat. The driver's screen logs every seat but the remote ones. */
  seatOf: (seat: string) => Who;
  now?: () => number;
}

/** The driving screen's line to the room. */
export function driverLink(o: DriverLinkOptions): LiveLink {
  const now = o.now ?? Date.now;
  let seq = 0;
  let lastKey = '';
  let lastState = -Infinity;
  let lastClock = -Infinity;
  let lastPaused: boolean | null = null;
  let latest: Snapshot | null = null;
  let logged = 0;
  let fined = 0;

  const sendState = (snap: Snapshot) => {
    o.live.send({ type: 'state', state: snap });
    lastState = now();
  };
  // A screen that joins late asks for the game so far.
  o.live.on('sync', () => latest && sendState(latest));

  return {
    presentCode: o.presentCode,
    publish(part) {
      const t = now();
      const s = part.state;
      seq += 1;
      const snap: Snapshot = { ...part, roomId: o.roomId, runId: o.runId, seq };
      latest = snap;
      o.live.sendTruck({ x: s.truck.x, y: s.truck.y, heading: s.truck.angle });

      const key = [
        s.mission,
        s.carrying,
        s.asking,
        s.paused,
        s.built.length,
        s.faded.length,
        part.log.length,
        part.infractions.length,
        part.ask?.phase,
        part.ask?.share,
        part.ask?.counter,
        part.finished,
      ].join('|');
      if (key !== lastKey || t - lastState > STATE_EVERY_MS) {
        lastKey = key;
        sendState(snap);
      }

      const { allowedS, usedS } = s.clock;
      if (allowedS !== null && (t - lastClock > CLOCK_EVERY_MS || s.paused !== lastPaused)) {
        lastClock = t;
        lastPaused = s.paused;
        o.live.send({
          type: 'clock',
          remainingS: Math.max(0, Math.ceil(allowedS - usedS)),
          running: !s.paused && !part.finished,
        });
      }

      // The event log: this screen writes for Scania and for the bots. A person on their own
      // screen writes their own answers (the database only lets them).
      if (o.client && savedRun(o.runId)) {
        for (const d of part.log.slice(logged)) {
          const seat = d.seat ?? d.decider;
          if (o.seatOf(seat) !== 'remote') void logDecision(o.client, o.runId, s.time, toRecord(d));
        }
        for (const f of part.infractions.slice(fined))
          void logInfraction(o.client, o.runId, f.at, f.kind);
      }
      logged = part.log.length;
      fined = part.infractions.length;
    },
    onAnswer(cb) {
      return o.live.on('answer', (m) =>
        cb({
          rel: m.rel,
          kind: m.counter !== undefined ? 'counter' : m.showedUp ? 'yes' : 'no',
          counter: m.counter,
          why: m.why ?? '',
          fade: m.faded === true,
        }),
      );
    },
  };
}

/** Sends a company's answer from its own screen. */
export function sendAnswer(live: LiveRoom, seat: string, a: RemoteAnswer): void {
  live.send({
    type: 'answer',
    rel: a.rel,
    decider: seat,
    showedUp: a.kind === 'yes',
    faded: a.fade,
    counter: a.counter,
    why: a.why || undefined,
  });
}

export interface Watched {
  snap: Snapshot | null;
  /** The truck from the latest `truck` message: newer than the snapshot. */
  truck: TruckPosition | null;
  /** Seconds left on the host's clock, as last announced. */
  clockLeft: number | null;
}

/** For the screens that watch: the latest snapshot, truck and clock from the channel. */
export function useLiveGame(live: LiveRoom | null): Watched {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [truck, setTruck] = useState<TruckPosition | null>(null);
  const [clockLeft, setClockLeft] = useState<number | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    if (!live) return;
    const stops = [
      live.on('state', (m) => {
        const s = m.state as Snapshot;
        if (!s || typeof s.seq !== 'number' || s.seq < seq.current) return;
        seq.current = s.seq;
        setSnap(s);
      }),
      live.on('truck', (m) => setTruck({ x: m.x, y: m.y, heading: m.heading })),
      live.on('clock', (m) => setClockLeft(m.remainingS)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [live]);
  return { snap, truck, clockLeft };
}

/**
 * A company's screen writes its own answers to the event log, once each, as they appear in
 * the host's snapshots (the final deal can be settled on the driver's screen, after a counter).
 */
export function useLogOwnAnswers(
  client: SupabaseClient | null,
  snap: Snapshot | null,
  seat: string,
): void {
  const done = useRef(new Set<string>());
  useEffect(() => {
    if (!client || !snap || !savedRun(snap.runId)) return;
    for (const d of snap.log) {
      if ((d.seat ?? d.decider) !== seat || done.current.has(d.rel)) continue;
      done.current.add(d.rel);
      void logDecision(client, snap.runId, snap.state.time, toRecord(d));
    }
  }, [client, snap, seat]);
}
