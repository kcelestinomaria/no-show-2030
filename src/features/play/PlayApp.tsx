import { useEffect, useMemo, useState } from 'react';
import { options } from '../../content/options';
import type { Option } from '../../domain/types';
import { SystemMap } from '../system-map';
import { Drive, type DriveResult } from './Drive';
import type { Mode } from './engine';
import { RoomCards, RoomDone, RoomReady } from './Room';
import { sfx } from './sfx';
import { buildTown } from './town';
import styles from './Play.module.css';

// Truck Town: a drive-around game made from the system map. Separate from the main
// four-screen journey and served at /play/.
//
// Two ways in. "Play" is the simple game: drive, deliver, build roads. "Who shows up?"
// is the provotype for a room: the audience holds the companies' cards and decides, at
// every drop-off, whether their company shows up for Scania's new future.

type Screen =
  | { name: 'start' }
  | { name: 'pick'; mode: Mode }
  | { name: 'ready'; option: Option }
  | { name: 'cards'; option: Option }
  | { name: 'drive'; option: Option; mode: Mode; run: number; bots: boolean }
  | { name: 'done'; option: Option; stars: number }
  | { name: 'roomDone'; option: Option; result: DriveResult };

/** A friendly name and picture for each strategy's town. */
const TOWN_LOOK: Record<string, { emoji: string; kid: string; color: string }> = {
  'better-freight-utilisation': { emoji: '🚚', kid: 'Fill up every truck', color: '#4dabf7' },
  'multimodal-logistics': { emoji: '🚆', kid: 'Trucks and trains together', color: '#20c997' },
  'flexible-freight-demand': { emoji: '⏰', kid: 'Deliver at smart times', color: '#ffa94d' },
  'circular-vehicle-lifecycle': { emoji: '♻️', kid: 'Fix it, reuse it', color: '#b197fc' },
};

export function PlayApp() {
  const [screen, setScreen] = useState<Screen>({ name: 'start' });
  // Each screen starts at the top.
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [screen.name]);
  const drive = (option: Option, mode: Mode, bots = false) =>
    setScreen({ name: 'drive', option, mode, run: Date.now(), bots });

  switch (screen.name) {
    case 'start':
      return (
        <Start
          onPlay={() => setScreen({ name: 'pick', mode: 'play' })}
          onRoom={() => setScreen({ name: 'pick', mode: 'room' })}
        />
      );
    case 'pick':
      return (
        <Pick
          room={screen.mode === 'room'}
          onBack={() => setScreen({ name: 'start' })}
          onPick={(option) =>
            screen.mode === 'room' ? setScreen({ name: 'ready', option }) : drive(option, 'play')
          }
        />
      );
    case 'ready':
      return (
        <RoomReady
          option={screen.option}
          onStart={(bots) => drive(screen.option, 'room', bots)}
          onCards={() => setScreen({ name: 'cards', option: screen.option })}
          onBack={() => setScreen({ name: 'pick', mode: 'room' })}
        />
      );
    case 'cards':
      return (
        <RoomCards
          option={screen.option}
          onBack={() => setScreen({ name: 'ready', option: screen.option })}
        />
      );
    case 'drive':
      return (
        <DriveScreen
          key={screen.run}
          option={screen.option}
          mode={screen.mode}
          bots={screen.bots}
          onHome={() =>
            setScreen(
              screen.mode === 'room'
                ? { name: 'ready', option: screen.option }
                : { name: 'pick', mode: 'play' },
            )
          }
          onDone={(result) =>
            setScreen(
              screen.mode === 'room'
                ? { name: 'roomDone', option: screen.option, result }
                : { name: 'done', option: screen.option, stars: result.stars },
            )
          }
        />
      );
    case 'roomDone':
      return (
        <RoomDone
          option={screen.option}
          result={screen.result}
          onAgain={() => drive(screen.option, 'room', screen.result.bots)}
          onHome={() => setScreen({ name: 'start' })}
        />
      );
    case 'done':
      return (
        <Done
          option={screen.option}
          stars={screen.stars}
          onAgain={() => drive(screen.option, 'play')}
          onPick={() => setScreen({ name: 'pick', mode: 'play' })}
        />
      );
  }
}

function Start({ onPlay, onRoom }: { onPlay: () => void; onRoom: () => void }) {
  return (
    <main className={styles.menu}>
      <h1 className={styles.title}>
        <span aria-hidden="true">🚚 </span>Truck Town
      </h1>
      <p className={styles.lead}>Drive the truck. Deliver the boxes. Build new roads!</p>

      <ol className={styles.howTo} aria-label="How to play">
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            🚚
          </span>
          <strong>Drive</strong>
          <span>Arrow keys, or hold your finger where you want to go</span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            📦
          </span>
          <strong>Grab the box</strong>
          <span>at the glowing place</span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            ⬇️
          </span>
          <strong>Drop it off</strong>
          <span>Follow the yellow arrow</span>
        </li>
      </ol>
      <p className={styles.extra}>Grab ⭐ on the way. Press 📯 to honk!</p>

      <button
        type="button"
        className={styles.play}
        onClick={() => {
          sfx.pickup();
          onPlay();
        }}
      >
        ▶ Play
      </button>
      <button type="button" className={styles.roomEntry} onClick={onRoom}>
        👥 Who shows up? <span>Play it with a room</span>
      </button>
      <a className={styles.back} href="/">
        Back to the main game
      </a>
    </main>
  );
}

function Pick({
  room,
  onPick,
  onBack,
}: {
  room: boolean;
  onPick: (o: Option) => void;
  onBack: () => void;
}) {
  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>{room ? 'Which future does Scania try?' : 'Pick a town'}</h1>
      <ul className={styles.towns}>
        {options.map((o) => {
          const look = TOWN_LOOK[o.id] ?? { emoji: '🏙️', kid: o.title, color: '#adb5bd' };
          return (
            <li key={o.id}>
              <button
                type="button"
                className={styles.town}
                style={{ '--town': look.color } as React.CSSProperties}
                onClick={() => {
                  sfx.pickup();
                  onPick(o);
                }}
              >
                <span className={styles.townEmoji} aria-hidden="true">
                  {look.emoji}
                </span>
                <strong className={styles.townKid}>{look.kid}</strong>
                <span className={styles.townReal}>{o.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={styles.linkButton} onClick={onBack}>
        ← Back
      </button>
    </main>
  );
}

function DriveScreen({
  option,
  mode,
  bots,
  onHome,
  onDone,
}: {
  option: Option;
  mode: Mode;
  bots: boolean;
  onHome: () => void;
  onDone: (result: DriveResult) => void;
}) {
  const town = useMemo(() => buildTown(option), [option]);
  return <Drive town={town} mode={mode} bots={bots} onHome={onHome} onDone={onDone} />;
}

function Done({
  option,
  stars,
  onAgain,
  onPick,
}: {
  option: Option;
  stars: number;
  onAgain: () => void;
  onPick: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const town = useMemo(() => buildTown(option), [option]);
  return (
    <main className={styles.menu}>
      <h1 className={styles.title}>
        <span aria-hidden="true">🎉 </span>You did it!
      </h1>
      <p className={styles.lead}>
        {town.missions.length} boxes delivered · ⭐ {stars}
      </p>
      <section className={styles.mapCard} aria-labelledby="done-map">
        <h2 id="done-map" className={styles.mapTitle}>
          The new {option.title} map you built
        </h2>
        <SystemMap
          option={option}
          actions={option.actions}
          selectedNodeId={selected}
          onSelectNode={setSelected}
        />
      </section>
      <div className={styles.doneButtons}>
        <button type="button" className={styles.play} onClick={onAgain}>
          ↻ Play again
        </button>
        <button type="button" className={styles.secondary} onClick={onPick}>
          🏙️ Another town
        </button>
      </div>
    </main>
  );
}
