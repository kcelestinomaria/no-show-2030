import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULTS, fairShare, objectiveFor } from '../../model';
import { building } from './engine';
import type { RemoteAnswer, Snapshot } from './live';
import { LiveTown, resultOf } from './LiveTown';
import { optionById } from './Lobby';
import { SECRET_AIM } from './Room';
import { rooms } from './rooms/local';
import type { Room } from './rooms/service';
import { Scorecard } from './Scorecard';
import { sfx } from './sfx';
import { buildTown } from './town';
import styles from './Play.module.css';
import ui from './Rooms.module.css';

// A company's own screen in a room. It follows the truck, shows the seat's card, and when
// Scania makes this company an offer, it answers here: show up, counter, or no-show.

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function CompanyView({
  room,
  actorId,
  onLeave,
}: {
  room: Room;
  actorId: string;
  onLeave: () => void;
}) {
  const option = optionById(room.optionId)!;
  const town = useMemo(() => buildTown(option), [option]);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const last = useRef(0);
  const me = building(town, actorId);
  const asks = town.missions.filter((m) => m.decider === actorId).length;

  useEffect(
    () =>
      rooms().watchGame(room.code, (s) => {
        if (s.seq < last.current) return;
        last.current = s.seq;
        setSnap(s);
      }),
    [room.code],
  );

  const ask = snap?.ask;
  const mine = ask && ask.decider === actorId && ask.phase === 'waiting' ? ask : null;
  const mission = mine ? town.missions.find((m) => m.id === mine.rel) : undefined;

  // A sound when it is this company's turn.
  const myTurn = !!mine;
  useEffect(() => {
    if (myTurn) sfx.offer();
  }, [myTurn]);

  if (snap?.finished) {
    return (
      <main className={styles.menu}>
        <h1 className={styles.subtitle}>Round over</h1>
        <p className={styles.lead}>Look at the big screen for the town the room built.</p>
        <Scorecard option={option} result={resultOf(snap)} />
        <button type="button" className={styles.secondary} onClick={onLeave}>
          🏠 Start
        </button>
      </main>
    );
  }

  return (
    <main className={ui.company}>
      <header className={ui.companyHead}>
        <span className={ui.seatEmoji} aria-hidden="true">
          {me.emoji}
        </span>
        <div>
          <h1 className={ui.companyName}>{me.name}</h1>
          <p className={ui.companyMeta}>
            Room {room.code} · Scania will ask you {asks} {asks === 1 ? 'time' : 'times'}
          </p>
        </div>
      </header>
      <p className={ui.secret}>
        <span aria-hidden="true">🤫</span> Secret aim: {SECRET_AIM[objectiveFor(actorId)]}
      </p>

      {snap ? (
        <LiveTown
          town={town}
          state={snap.state}
          view="follow"
          label="The truck, live, as Scania drives it."
        />
      ) : (
        <p className={styles.extra}>Waiting for Scania to start driving…</p>
      )}

      {mine && mission && (
        <Answer
          key={mission.id}
          companyName={me.name}
          label={mission.label}
          from={building(town, mission.from)}
          to={building(town, mission.to)}
          share={mine.share ?? 0.5}
          replaces={
            mission.replaces
              ? `${building(town, mission.replaces.from).name} ${mission.replaces.label} ${building(town, mission.replaces.to).name}`
              : undefined
          }
          onAnswer={(a) => rooms().answer(room.code, { ...a, rel: mission.id })}
        />
      )}
      {ask && !mine && ask.decider !== 'scania' && (
        <p className={ui.waitLine}>
          {building(town, ask.decider).emoji} {building(town, ask.decider).name} is deciding…
        </p>
      )}
    </main>
  );
}

function Answer({
  companyName,
  label,
  from,
  to,
  share,
  replaces,
  onAnswer,
}: {
  companyName: string;
  label: string;
  from: { emoji: string; name: string };
  to: { emoji: string; name: string };
  share: number;
  replaces?: string;
  onAnswer: (a: Omit<RemoteAnswer, 'rel'>) => void;
}) {
  const [why, setWhy] = useState('');
  const [letFade, setLetFade] = useState(false);
  const [countering, setCountering] = useState(false);
  const [counter, setCounter] = useState(Math.round(fairShare(DEFAULTS) * 20) * 5);
  const [sent, setSent] = useState(false);
  const send = (a: Omit<RemoteAnswer, 'rel'>) => {
    setSent(true);
    onAnswer(a);
  };

  if (sent) return <p className={ui.waitLine}>Sent. Watch the road…</p>;

  return (
    <section className={ui.answer} role="dialog" aria-labelledby="answer-title">
      <h2 id="answer-title" className={styles.askTitle}>
        {companyName}, will you show up?
      </h2>
      <p className={styles.askLink}>
        <span>
          {from.emoji} {from.name}
        </span>
        <strong>{label}</strong>
        <span>
          {to.emoji} {to.name}
        </span>
      </p>
      <p className={styles.askNote}>
        Scania asks to keep {pct(share)} of the gain. You get {pct(1 - share)}.
      </p>
      <label className={styles.askHint} htmlFor="why">
        Why? One sentence (you can leave it empty)
      </label>
      <input
        id="why"
        className={styles.askInput}
        value={why}
        maxLength={200}
        autoComplete="off"
        onChange={(e) => setWhy(e.target.value)}
      />
      {replaces && !countering && (
        <label className={styles.botSwitch}>
          <input type="checkbox" checked={letFade} onChange={(e) => setLetFade(e.target.checked)} />
          <span>🍂 Let today’s “{replaces}” fade</span>
        </label>
      )}
      {countering ? (
        <>
          <label className={styles.offer} htmlFor="counter">
            <span>
              Scania may keep <strong>{counter}%</strong>
            </span>
            <input
              id="counter"
              type="range"
              min={10}
              max={90}
              step={5}
              value={counter}
              onChange={(e) => setCounter(Number(e.target.value))}
            />
          </label>
          <div className={styles.askButtons}>
            <button
              type="button"
              className={styles.yes}
              onClick={() => send({ kind: 'counter', counter: counter / 100, why, fade: false })}
            >
              Send the counter
            </button>
            <button type="button" className={styles.skip} onClick={() => setCountering(false)}>
              Back
            </button>
          </div>
        </>
      ) : (
        <div className={styles.askButtons}>
          <button
            type="button"
            className={styles.yes}
            onClick={() => send({ kind: 'yes', why, fade: letFade })}
          >
            ✅ Show up
          </button>
          <button type="button" className={styles.skip} onClick={() => setCountering(true)}>
            🔁 Counter
          </button>
          <button
            type="button"
            className={styles.no}
            onClick={() => send({ kind: 'no', why, fade: false })}
          >
            🚫 No-show
          </button>
        </div>
      )}
    </section>
  );
}
