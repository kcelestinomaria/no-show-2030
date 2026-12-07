import { useEffect, useMemo, useRef, useState } from 'react';
import { buildContext, scoreRun } from '../../model';
import type { Snapshot } from './live';
import { LiveTown, resultOf } from './LiveTown';
import { optionById } from './Lobby';
import { readRuns, ranked } from './rooms/leaderboard';
import { rooms } from './rooms/local';
import type { Room } from './rooms/service';
import { formatClock } from './rules';
import { toRunLog } from './Scorecard';
import { TensionGauge, useCountUp } from './ScoreVisuals';
import { building } from './engine';
import { buildTown } from './town';
import ui from './Rooms.module.css';

// N22: the big screen. The whole town, live, with the score moving as the room decides,
// the clock, what each company just said, and how this room compares with the others.
// Read-only: spectators watch here instead of taking a seat.

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function Presenter({ code }: { code: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const last = useRef(0);

  useEffect(() => {
    const svc = rooms();
    void svc.get(code).then(setRoom);
    const stopRoom = svc.watch(code, setRoom);
    const stopGame = svc.watchGame(code, (s) => {
      if (s.seq < last.current) return;
      last.current = s.seq;
      setSnap(s);
    });
    return () => {
      stopRoom();
      stopGame();
    };
  }, [code]);

  const optionId = snap?.optionId ?? room?.optionId;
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

  const board = useMemo(
    () => (optionId ? ranked(readRuns(), optionId).slice(0, 5) : []),
    // Read again when a round ends, so the new run shows up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [optionId, snap?.finished],
  );

  const shown = useCountUp(Math.round(score?.rdi ?? 0), 600);

  if (!town || !option) {
    return (
      <main className={ui.presenter}>
        <div className={ui.waiting}>
          <p className={ui.codeLabel}>Join at /play/ with the code</p>
          <p className={ui.bigCode}>{code}</p>
          <p>Waiting for the room to start…</p>
        </div>
      </main>
    );
  }

  const state = snap?.state ?? null;
  const left =
    state && state.clock.allowedS !== null ? state.clock.allowedS - state.clock.usedS : null;
  const ask = snap?.ask;
  const recent = (snap?.log ?? []).slice(-5).reverse();
  const people = room?.seats.filter((s) => s.playerId) ?? [];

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
              {people.map((s) => `${building(town, s.actorId).emoji} ${s.playerName}`).join(' · ')}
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
