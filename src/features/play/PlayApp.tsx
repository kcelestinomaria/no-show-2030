import { useMemo, useState } from 'react';
import { options } from '../../content/options';
import type { Option } from '../../domain/types';
import { SystemMap } from '../system-map';
import { Drive } from './Drive';
import { sfx } from './sfx';
import { buildTown } from './town';
import styles from './Play.module.css';

// Truck Town: a drive-around game made from the system map. Separate from the main
// four-screen journey and served at /play/.

type Screen =
  | { name: 'start' }
  | { name: 'pick' }
  | { name: 'drive'; option: Option; run: number }
  | { name: 'done'; option: Option; stars: number };

/** A friendly name and picture for each strategy's town. */
const TOWN_LOOK: Record<string, { emoji: string; kid: string; color: string }> = {
  'better-freight-utilisation': { emoji: '🚚', kid: 'Fill up every truck', color: '#4dabf7' },
  'multimodal-logistics': { emoji: '🚆', kid: 'Trucks and trains together', color: '#20c997' },
  'flexible-freight-demand': { emoji: '⏰', kid: 'Deliver at smart times', color: '#ffa94d' },
  'circular-vehicle-lifecycle': { emoji: '♻️', kid: 'Fix it, reuse it', color: '#b197fc' },
};

export function PlayApp() {
  const [screen, setScreen] = useState<Screen>({ name: 'start' });

  if (screen.name === 'start') return <Start onPlay={() => setScreen({ name: 'pick' })} />;
  if (screen.name === 'pick') {
    return <Pick onPick={(option) => setScreen({ name: 'drive', option, run: Date.now() })} />;
  }
  if (screen.name === 'drive') {
    return (
      <DriveScreen
        key={screen.run}
        option={screen.option}
        onHome={() => setScreen({ name: 'pick' })}
        onDone={(stars) => setScreen({ name: 'done', option: screen.option, stars })}
      />
    );
  }
  return (
    <Done
      option={screen.option}
      stars={screen.stars}
      onAgain={() => setScreen({ name: 'drive', option: screen.option, run: Date.now() })}
      onPick={() => setScreen({ name: 'pick' })}
    />
  );
}

function Start({ onPlay }: { onPlay: () => void }) {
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
      <a className={styles.back} href="/">
        Back to the main game
      </a>
    </main>
  );
}

function Pick({ onPick }: { onPick: (o: Option) => void }) {
  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>Pick a town</h1>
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
    </main>
  );
}

function DriveScreen({
  option,
  onHome,
  onDone,
}: {
  option: Option;
  onHome: () => void;
  onDone: (stars: number) => void;
}) {
  const town = useMemo(() => buildTown(option), [option]);
  return <Drive town={town} onHome={onHome} onDone={onDone} />;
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
