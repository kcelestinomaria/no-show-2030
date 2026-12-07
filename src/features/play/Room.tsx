import { useEffect, useMemo, useRef, useState } from 'react';
import { systemNodes } from '../../content/actors';
import type { Option } from '../../domain/types';
import { buildContext, MODEL_VERSION, objectiveFor, scoreRun } from '../../model';
import { SystemMap } from '../system-map';
import { drawFrame, makeScenery } from './draw';
import type { Decision, DriveResult } from './Drive';
import { formatClock, roundClockSeconds } from './rules';
import { placeOnServer } from './rooms/backend';
import { placeOf, ranked, saveRun } from './rooms/leaderboard';
import { PlaytestPanel } from './PlaytestPanel';
import { Scorecard, toRunLog } from './Scorecard';
import { buildTown, emojiFor, type Town } from './town';
import styles from './Play.module.css';

// "Who shows up?": Truck Town as a provotype for a room. The screens around the drive:
// setting up, the printable role cards, and the town the room built.

/** Each company's secret aim, in one line. It is on that company's card only. */
export const SECRET_AIM = {
  profit: 'Come out of this with more profit than you started with.',
  planet: 'Make sure the deals really cut emissions.',
  stability: 'Keep partners you can count on until 2030.',
} as const;

const QUESTION = 'Whose future has to show up for Scania’s to happen?';

/** The companies that are asked to show up in this town, with their roles. */
function deciders(option: Option, town: Town) {
  const ids = [...new Set(town.missions.map((m) => m.decider))].filter((id) => id !== 'scania');
  return ids.map((id) => ({
    id,
    name: systemNodes.find((n) => n.id === id)?.name ?? id,
    emoji: emojiFor(id),
    roles: option.actions.flatMap((a) =>
      a.actors.filter((r) => r.actorId === id).map((r) => r.role),
    ),
    asks: town.missions.filter((m) => m.decider === id).length,
    aim: SECRET_AIM[objectiveFor(id)],
  }));
}

export function RoomReady({
  option,
  onStart,
  onCards,
  onBack,
}: {
  option: Option;
  onStart: (bots: boolean) => void;
  onCards: () => void;
  onBack: () => void;
}) {
  const town = useMemo(() => buildTown(option), [option]);
  const people = deciders(option, town);
  const [bots, setBots] = useState(false);
  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>Who shows up?</h1>
      <p className={styles.lead}>{option.title}</p>

      <ol className={styles.howTo} aria-label="How it works">
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            🃏
          </span>
          <strong>Hand out cards</strong>
          <span>
            {people.length} companies, one card each. A Scania guest drives. Experts get 💡.
          </span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            ✅🚫
          </span>
          <strong>They decide</strong>
          <span>At each stop, that company shows up or not, and says why.</span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            🗺️
          </span>
          <strong>See the town</strong>
          <span>The roads the room built, and the ones it left broken.</span>
        </li>
      </ol>

      <p className={styles.extra}>
        {town.missions.length} decisions · {formatClock(roundClockSeconds(town.missions.length))} on
        the clock
      </p>

      <label className={styles.botSwitch}>
        <input type="checkbox" checked={bots} onChange={(e) => setBots(e.target.checked)} />
        <span>🤖 Bots answer for the companies</span>
      </label>

      <div className={styles.doneButtons}>
        <button type="button" className={styles.play} onClick={() => onStart(bots)}>
          ▶ Start
        </button>
        <button type="button" className={styles.secondary} onClick={onCards}>
          🖨 Role cards
        </button>
      </div>
      <button type="button" className={styles.linkButton} onClick={onBack}>
        ← Another future
      </button>
    </main>
  );
}

export function RoomCards({ option, onBack }: { option: Option; onBack: () => void }) {
  const town = useMemo(() => buildTown(option), [option]);
  const people = deciders(option, town);
  const ownAsks = town.missions.filter((m) => m.decider === 'scania').length;
  return (
    <main className={styles.cardsPage}>
      <div className={styles.cardsBar}>
        <button type="button" className={styles.linkButton} onClick={onBack}>
          ← Back
        </button>
        <h1 className={styles.cardsTitle}>Role cards · {option.title}</h1>
        <button type="button" className={styles.secondary} onClick={() => window.print()}>
          🖨 Print
        </button>
      </div>
      <ul className={styles.cards}>
        <li className={`${styles.card} ${styles.cardScania}`}>
          <span className={styles.cardEmoji} aria-hidden="true">
            🏭
          </span>
          <h2>Scania</h2>
          <p className={styles.cardRole}>You drive. You need the others to show up.</p>
          {ownAsks > 0 && (
            <p className={styles.cardAsks}>
              You decide {ownAsks} {ownAsks === 1 ? 'time' : 'times'} about your own investments.
            </p>
          )}
          <p className={styles.cardPrompt}>Your old way:</p>
          <span className={styles.cardLine} />
          <p className={styles.cardPrompt}>What you need from the others:</p>
          <span className={styles.cardLine} />
        </li>
        {people.map((p) => (
          <li key={p.id} className={styles.card}>
            <span className={styles.cardEmoji} aria-hidden="true">
              {p.emoji}
            </span>
            <h2>{p.name}</h2>
            {p.roles[0] && <p className={styles.cardRole}>{p.roles[0]}</p>}
            <p className={styles.cardAsks}>
              Scania will ask you {p.asks} {p.asks === 1 ? 'time' : 'times'}.
            </p>
            <p className={styles.cardSecret}>
              <span aria-hidden="true">🤫</span> Secret: {p.aim}
            </p>
            <p className={styles.cardPrompt}>My 2030 goal:</p>
            <span className={styles.cardLine} />
            <p className={styles.cardPrompt}>I would no-show if…</p>
            <span className={styles.cardLine} />
          </li>
        ))}
        <li className={`${styles.card} ${styles.cardIlluminator}`}>
          <span className={styles.cardEmoji} aria-hidden="true">
            💡
          </span>
          <h2>Illuminator</h2>
          <p className={styles.cardRole}>
            Stop the game once. Name a cost nobody sees, or someone left out.
          </p>
        </li>
      </ul>
    </main>
  );
}

/** The whole town at once, as the room left it. */
function Overview({ town, result }: { town: Town; result: DriveResult }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scenery = useMemo(() => makeScenery(town), [town]);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const view = { w: canvas.clientWidth, h: canvas.clientHeight };
      canvas.width = Math.round(view.w * dpr);
      canvas.height = Math.round(view.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const zoom = Math.min(view.w / town.width, view.h / town.height);
      const cam = { x: town.width / 2, y: town.height / 2, zoom };
      drawFrame(ctx, town, result.state, scenery, [], cam, view, { minimap: false });
    };
    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, [town, result, scenery]);
  return (
    <canvas
      ref={ref}
      className={styles.overview}
      style={{ aspectRatio: `${town.width} / ${town.height}` }}
      role="img"
      aria-label="The whole town as the room left it. Green and orange roads showed up, red broken roads are no-shows, pale roads faded."
    />
  );
}

function toCsv(log: Decision[]): string {
  const cell = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = [
    '#',
    'Decided by',
    'From',
    'Relationship',
    'To',
    'Kind',
    'Share Scania kept',
    'Seconds',
    'Answered by',
    'Answer',
    'Why',
    'Let fade',
  ];
  const rows = log.map((d) =>
    [
      d.n,
      d.decider,
      d.from,
      d.label,
      d.to,
      d.kind,
      d.share === undefined ? '' : Math.round(d.share * 100) + '%',
      d.seconds,
      d.bot ? 'bot' : 'person',
      d.outcome === 'showed-up' ? 'Show up' : 'No-show',
      d.why,
      d.faded,
    ]
      .map(cell)
      .join(','),
  );
  return [head.map(cell).join(','), ...rows].join('\r\n');
}

function download(option: Option, log: Decision[]) {
  const blob = new Blob(['﻿' + toCsv(log)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `who-shows-up-${option.id}-${new Date().toISOString().slice(0, 16).replace(':', '')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function RoomDone({
  option,
  result,
  onAgain,
  onHome,
  runId,
  team,
  finishedAt,
  server,
}: {
  option: Option;
  result: DriveResult;
  onAgain?: () => void;
  onHome: () => void;
  /** Set to put this run on the leaderboard (once). */
  runId?: string;
  team?: string;
  /** When the round ended, for the leaderboard. */
  finishedAt?: number;
  /** The run was scored on the server: its place comes from there, not this browser. */
  server?: boolean;
}) {
  const town = useMemo(() => buildTown(option), [option]);
  const [serverPlace, setServerPlace] = useState<{ n: number; of: number }>();
  useEffect(() => {
    if (!server || !runId) return;
    let on = true;
    void placeOnServer(option.id, runId).then(
      (p) => on && setServerPlace(p),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [server, runId, option.id]);
  // The leaderboard, ranked by par. Saved once per run, in this browser when offline.
  const localPlace = useMemo(() => {
    if (!runId || server) return undefined;
    const score = scoreRun(buildContext(option), toRunLog(option, result));
    const runs = saveRun({
      id: runId,
      optionId: option.id,
      team: team ?? 'This room',
      rdi: score.rdi,
      parShare: score.parShare,
      at: finishedAt ?? 0,
      modelVersion: MODEL_VERSION,
    });
    const n = placeOf(runs, runId, option.id);
    return n === null ? undefined : { n, of: ranked(runs, option.id).length };
  }, [runId, team, option, result, finishedAt, server]);
  const place = server ? serverPlace : localPlace;
  const [selected, setSelected] = useState<string | null>(null);
  const { log } = result;
  const showed = log.filter((d) => d.outcome === 'showed-up').length;
  const refused = log.length - showed;
  const faded = log.filter((d) => d.faded).length;
  const replaced = town.missions.filter((m) => m.replaces).length;

  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>The town this room built</h1>
      <ul className={styles.stats} aria-label="What the room decided">
        <li className={styles.statYes}>✅ {showed} showed up</li>
        <li className={styles.statNo}>🚫 {refused} no-shows</li>
        <li className={styles.statFade}>
          🍂 {faded} of {replaced} old {replaced === 1 ? 'way' : 'ways'} let go
        </li>
      </ul>

      <section className={styles.mapCard} aria-label="The town">
        <Overview town={town} result={result} />
      </section>

      <Scorecard option={option} result={result} place={place} />

      <p className={styles.question}>{QUESTION}</p>

      <section className={styles.logCard} aria-labelledby="log-title">
        <div className={styles.logHead}>
          <h2 id="log-title" className={styles.mapTitle}>
            What the room said
          </h2>
          <button type="button" className={styles.linkButton} onClick={() => download(option, log)}>
            ⬇ Download (CSV)
          </button>
        </div>
        <ol className={styles.log}>
          {log.map((d) => (
            <li key={d.n} className={d.outcome === 'no-show' ? styles.logNo : styles.logYes}>
              <span className={styles.logMark} aria-hidden="true">
                {d.outcome === 'no-show' ? '🚫' : '✅'}
              </span>
              <span>
                <strong>{d.decider}</strong>
                {d.outcome === 'no-show' ? ' did not show up for ' : ' showed up for '}“{d.from}{' '}
                {d.label} → {d.to}”{d.why && <span className={styles.logWhy}> “{d.why}”</span>}
                {d.faded && <span className={styles.logFade}> 🍂 let go: {d.faded}</span>}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {runId && (
        <PlaytestPanel
          option={option}
          result={result}
          runId={runId}
          endedAt={finishedAt ?? 0}
          stopsTotal={town.missions.length}
        />
      )}

      <details className={styles.planCard}>
        <summary>The plan, if everyone had shown up</summary>
        <SystemMap
          option={option}
          actions={option.actions}
          selectedNodeId={selected}
          onSelectNode={setSelected}
        />
      </details>

      <div className={styles.doneButtons}>
        {onAgain && (
          <button type="button" className={styles.play} onClick={onAgain}>
            ↻ Again
          </button>
        )}
        <button type="button" className={styles.secondary} onClick={onHome}>
          🏠 Start
        </button>
      </div>
    </main>
  );
}
