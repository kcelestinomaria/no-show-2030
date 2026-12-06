import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { REDUCED_MOTION, useMediaQuery } from '../../lib/useMediaQuery';
import styles from './Play.module.css';

// Confetti that falls over the results when the room wins. Pure CSS, so it costs nothing while
// idle, ends by itself, and is skipped for people who ask for less motion.

const COLORS = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#da77f2', '#ff922b'];
const SHOW_MS = 7000;

/** A small seeded generator, so the same win looks the same and rendering stays pure. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function Celebrate({ pieces = 90 }: { pieces?: number }) {
  const reduce = useMediaQuery(REDUCED_MOTION);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const id = window.setTimeout(() => setVisible(false), SHOW_MS);
    return () => window.clearTimeout(id);
  }, []);

  const bits = useMemo(() => {
    const rand = seeded(2030);
    return Array.from({ length: pieces }, (_, i) => ({
      left: rand() * 100,
      delay: rand() * 1.6,
      duration: 3 + rand() * 2.5,
      size: 8 + rand() * 8,
      spin: (rand() < 0.5 ? -1 : 1) * (360 + rand() * 540),
      sway: (rand() - 0.5) * 160,
      color: COLORS[i % COLORS.length],
      round: i % 3 === 0,
    }));
  }, [pieces]);

  if (reduce || !visible) return null;
  return (
    <div className={styles.confetti} aria-hidden="true" data-testid="confetti">
      {bits.map((b, i) => (
        <span
          key={i}
          className={b.round ? styles.confettiDot : styles.confettiBit}
          style={
            {
              left: `${b.left}%`,
              width: b.size,
              height: b.round ? b.size : b.size * 0.5,
              background: b.color,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.duration}s`,
              '--spin': `${b.spin}deg`,
              '--sway': `${b.sway}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
