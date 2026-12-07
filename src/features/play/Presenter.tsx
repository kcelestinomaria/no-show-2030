import { useEffect, useMemo, useState } from 'react';
import { ROOM_CODE, type RoomView } from '../../lib/rooms';
import { buildContext, scoreRun } from '../../model';
import { useLiveGame } from './liveGame';
import { LiveTown, resultOf } from './LiveTown';
import { optionById } from './Lobby';
import { bestRuns, roomsApi, useLiveRoom, type BoardRow, type Me } from './rooms/backend';
import { localLive, screenLive } from './rooms/localLive';
import { formatClock } from './rules';
import { toRunLog } from './Scorecard';
import { TensionGauge, useCountUp } from './ScoreVisuals';
import { building } from './engine';
import { buildTown } from './town';
import ui from './Rooms.module.css';

// N22: the big screen. The whole town, live, with the score moving as the room decides,
// the clock, what each company just said, and how this room compares with the others.
// Read-only: spectators watch here instead of taking a seat. A six-character code is a room
// (Luke's rooms and live channel); a four-letter code is a one-screen round in this browser.

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function Presenter({ code, me }: { code: string; me: Me }) {
  const isRoom = ROOM_CODE.test(code);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!isRoom) return;
    const api = roomsApi(me);
    let stop = () => {};
    let on = true;
    void api.findRoom(code).then(
      (found) => {
        if (!on) return;
        setRoom(found);
        stop = api.watchRoom(found.id, (r) => r && setRoom(r));
      },
      () => on && setMissing(true),
    );
    return () => {
      on = false;
      stop();
    };
  }, [code, isRoom, me]);

  const live = useLiveRoom(
    isRoom
      ? room && {
          roomId: room.id,
          hostId: room.hostId,
          me: { id: me.id, nickname: me.nickname, seat: null },
        }
      : screenLive(code, null),
    isRoom ? undefined : localLive,
  );
  const { snap, truck, clockLeft } = useLiveGame(live);

  const optionId = snap?.optionId ?? room?.town;
  const option = optionId ? optionById(optionId) : undefined;
  const town = useMemo(() => (option ? buildTown(option) : null), [option]);

  // The score so far: only when an answer or a fine changes it, not on every frame.
  const decided = snap?.log.length ?? 0;
  const fines = snap?.infractions.length ?? 0;
  const score = useMemo(() => {
    if (!snap || !option) return null;
    return scoreRun(buildContext(option), toRunLog(option, resultOf(snap)));
    // `snap` changes every frame; the score only when these do.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [option, decided, fines, snap?.finished]);

  const board = useBoard(optionId, !!snap?.finished);

  const shown = useCountUp(Math.round(score?.rdi ?? 0), 600);

  if (missing) {
    return (
      <main className={ui.presenter}>
        <div className={ui.waiting}>
          <p className={ui.bigCode}>{code}</p>
          <p>No room with this code. It may have closed.</p>
        </div>
      </main>
    );
  }

  if (!town || !option) {
    return (
      <main className={ui.presenter}>
        <div className={ui.waiting}>
          <p className={ui.codeLabel}>{isRoom ? 'Join at /play/ with the code' : 'Big screen'}</p>
          <p className={ui.bigCode}>{code}</p>
          <p>Waiting for the room to start…</p>
        </div>
      </main>
    );
  }

  const state = snap?.state ?? null;
  // The host announces the clock every second; a snapshot's clock is older.
  const left =
    clockLeft ??
    (state && state.clock.allowedS !== null ? state.clock.allowedS - state.clock.usedS : null);
  const ask = snap?.ask;
  const recent = (snap?.log ?? []).slice(-5).reverse();
  const people = room?.seats.filter((s) => s.playerId && s.key !== 'scania') ?? [];

  return (
    <main className={ui.presenter}>
      <section className={ui.stage}>
        <header className={ui.stageHead}>
          <h1 className={ui.stageTitle}>{option.title}</h1>
          <span className={ui.stageCode}>Room {code}</span>
        </header>
        <LiveTown
          town={town}
          state={state}
          truck={truck}
          view="whole"
          label="The whole town, live. Green and orange roads showed up, red broken roads are no-shows."
        />
        {ask && (
          <p className={ui.banner} role="status">
            {ask.phase === 'offer'
              ? `🤝 Scania is making ${building(town, ask.decider).name} an offer…`
              : ask.counter !== undefined
                ? `🔁 ${building(town, ask.decider).name} counters: Scania keeps ${pct(ask.counter)}`
                : `${building(town, ask.decider).emoji} ${building(town, ask.decider).name} decides${ask.share !== undefined ? `: Scania asks to keep ${pct(ask.share)}` : ''}`}
          </p>
        )}
        {!snap && <p className={ui.banner}>Waiting for Scania to start driving…</p>}
      </section>

      <aside className={ui.side}>
        <div className={ui.tiles}>
          <div className={ui.tile}>
            <span className={ui.tileLabel}>Score</span>
            <strong
              className={ui.tileValue}
              aria-label={`${Math.round(score?.rdi ?? 0)} out of 100`}
            >
              {Math.round(shown)}
            </strong>
            <span className={ui.tileSub}>{score ? `${pct(score.parShare)} of par` : '—'}</span>
          </div>
          <div className={ui.tile}>
            <span className={ui.tileLabel}>Clock</span>
            <strong className={left !== null && left <= 30 ? ui.tileValueLow : ui.tileValue}>
              {left === null ? '—' : formatClock(left)}
            </strong>
            <span className={ui.tileSub}>
              {snap ? `${snap.state.mission} of ${town.missions.length} stops` : ''}
            </span>
          </div>
        </div>

        {score && <TensionGauge profit={score.profitIndex} planet={score.planetIndex} />}

        <section aria-labelledby="feed-title">
          <h2 id="feed-title" className={ui.sideTitle}>
            Just decided
          </h2>
          {recent.length === 0 ? (
            <p className={ui.muted}>Nobody yet.</p>
          ) : (
            <ol className={ui.feed}>
              {recent.map((d) => (
                <li key={d.n} className={d.outcome === 'no-show' ? ui.feedNo : ui.feedYes}>
                  <strong>
                    {d.outcome === 'no-show' ? '🚫' : '✅'} {d.decider}
                  </strong>{' '}
                  {d.label}
                  {d.why && <span className={ui.muted}> “{d.why}”</span>}
                </li>
              ))}
            </ol>
          )}
        </section>

        {people.length > 0 && (
          <section aria-labelledby="seats-title">
            <h2 id="seats-title" className={ui.sideTitle}>
              At the table
            </h2>
            <p className={ui.muted}>
              {people.map((s) => `${building(town, s.key).emoji} ${s.nickname}`).join(' · ')}
            </p>
          </section>
        )}

        <section aria-labelledby="board-title">
          <h2 id="board-title" className={ui.sideTitle}>
            🏆 Best rooms in this town
          </h2>
          {board.length === 0 ? (
            <p className={ui.muted}>No finished rounds yet.</p>
          ) : (
            <ol className={ui.board}>
              {board.map((r) => (
                <li key={r.id}>
                  <span>{r.team}</span>
                  <strong>{pct(r.parShare)}</strong>
                </li>
              ))}
            </ol>
          )}
          <p className={ui.muted}>Ranked by score against the best the town allows.</p>
        </section>
      </aside>
    </main>
  );
}

/** The best runs in this town, read again when a round ends. */
function useBoard(optionId: string | undefined, finished: boolean): BoardRow[] {
  const [board, setBoard] = useState<BoardRow[]>([]);
  useEffect(() => {
    if (!optionId) return;
    let on = true;
    // The server scores a run a moment after it ends: ask again shortly after.
    const read = () =>
      void bestRuns(optionId).then(
        (rows) => on && setBoard(rows),
        () => {},
      );
    read();
    const again = finished ? window.setTimeout(read, 4000) : 0;
    return () => {
      on = false;
      window.clearTimeout(again);
    };
  }, [optionId, finished]);
  return board;
}
