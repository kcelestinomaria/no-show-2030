import { useEffect, useRef, useState } from 'react';
import type { Score } from '../../model';
import { useMediaQuery, REDUCED_MOTION } from '../../lib/useMediaQuery';
import styles from './Score.module.css';

// N23: the scorecard's pictures, drawn from Celestine's Score object. It leads with the tension
// between profit and planet, then the number counting up, how close the room came to the best
// its town allows, and the shape of how it played. Every value also has a plain-text version.

/** Profit and planet. A pair checked for colour-blind readers, and always labelled too. */
export const PROFIT = '#b45309';
export const PLANET = '#2f9e44';
const SHAPE = '#1c7ed6';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Counts up to a number, once. Shows it at once for people who prefer less motion. */
export function useCountUp(target: number, ms = 1200): number {
  const still = useMediaQuery(REDUCED_MOTION);
  const animate = !still && typeof window.requestAnimationFrame === 'function';
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (!animate) return;
    let frame = 0;
    const t0 = performance.now();
    const start = from.current;
    const tick = (now: number) => {
      const k = clamp((now - t0) / ms);
      const v = start + (target - start) * (1 - Math.pow(1 - k, 3));
      from.current = v;
      setValue(v);
      if (k < 1) frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, ms, animate]);
  return animate ? value : target;
}

/** The six sides of how a room played, each 0 to 1. */
export interface Profile {
  key: string;
  label: string;
  value: number;
  hint: string;
}

export function profileOf(score: Score): Profile[] {
  const rels = score.relations;
  const showed = rels.filter((r) => r.showedUp);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  return [
    {
      key: 'profit',
      label: '💰 Profit',
      value: clamp(score.profitIndex),
      hint: 'Economic value the room created, against the town’s target.',
    },
    {
      key: 'planet',
      label: '🌍 Planet',
      value: clamp(score.planetIndex),
      hint: 'Emissions avoided, after rebound, against the town’s target.',
    },
    {
      key: 'trust',
      label: '🤝 Trust',
      value: clamp(mean(showed.map((r) => r.trust))),
      hint: 'How much the partners who showed up trust Scania.',
    },
    {
      key: 'fair',
      label: '⚖️ Fair deals',
      // A gap of 0.4 or more from the fair split counts as fully unfair.
      value: showed.length ? clamp(1 - mean(showed.map((r) => Math.abs(r.gap))) / 0.4) : 0,
      hint: 'How close Scania’s offers were to a fair split.',
    },
    {
      key: 'showed',
      label: '✅ Showed up',
      value: rels.length ? showed.length / rels.length : 0,
      hint: 'Share of the relationships that happened.',
    },
    {
      key: 'clean',
      label: '🧼 Clean driving',
      value: clamp((score.conduct - 0.9) / 0.1),
      hint: 'Driving without police trouble.',
    },
  ];
}

/** Profit against planet: a needle between the two poles, grey and balanced in the middle. */
export function TensionGauge({ profit, planet }: { profit: number; planet: number }) {
  const gap = profit - planet;
  const at = 50 - gap * 50;
  const points = Math.round(Math.abs(gap) * 100);
  const words =
    points < 5
      ? 'Profit and planet are in balance.'
      : gap > 0
        ? `Profit is ${points} points ahead of planet.`
        : `Planet is ${points} points ahead of profit.`;
  return (
    <figure className={styles.gauge}>
      <figcaption className={styles.gaugeWords}>{words}</figcaption>
      <div
        className={styles.gaugeTrack}
        role="img"
        aria-label={`${words} Profit ${pct(profit)}, planet ${pct(planet)}.`}
        style={{ '--profit': PROFIT, '--planet': PLANET } as React.CSSProperties}
      >
        <span className={styles.gaugeNeedle} style={{ left: `${at}%` }} title={words} />
      </div>
      <div className={styles.gaugeEnds} aria-hidden="true">
        <span style={{ color: PROFIT }}>💰 {pct(profit)}</span>
        <span>balanced</span>
        <span style={{ color: PLANET }}>🌍 {pct(planet)}</span>
      </div>
    </figure>
  );
}

/** The room's score as a bar, the likely range behind it, and a mark for the best possible. */
export function ParChart({
  rdi,
  par,
  low,
  high,
}: {
  rdi: number;
  par: number;
  low: number;
  high: number;
}) {
  const w = 320;
  const x = (v: number) => (Math.max(0, Math.min(100, v)) / 100) * w;
  const label = `Score ${Math.round(rdi)}, likely ${Math.round(low)} to ${Math.round(high)}. The best this town allows is ${Math.round(par)}.`;
  return (
    <figure className={styles.par}>
      <svg viewBox={`-8 0 ${w + 16} 74`} role="img" aria-label={label}>
        <line x1={0} x2={w} y1={44} y2={44} className={styles.axis} />
        {[0, 25, 50, 75, 100].map((v) => (
          <text key={v} x={x(v)} y={64} className={styles.tick} textAnchor="middle">
            {v}
          </text>
        ))}
        <rect
          x={x(low)}
          y={18}
          width={Math.max(2, x(high) - x(low))}
          height={26}
          rx={4}
          className={styles.band}
        >
          <title>{`Likely ${Math.round(low)} to ${Math.round(high)}`}</title>
        </rect>
        <path
          d={`M0 26 H${Math.max(0, x(rdi) - 4)} a4 4 0 0 1 4 4 V40 a4 4 0 0 1 -4 4 H0 Z`}
          fill={SHAPE}
        >
          <title>{`Your score: ${Math.round(rdi)}`}</title>
        </path>
        <line x1={x(par)} x2={x(par)} y1={8} y2={48} className={styles.parMark}>
          <title>{`Best possible: ${Math.round(par)}`}</title>
        </line>
        <text x={x(par)} y={8} className={styles.parLabel} textAnchor="middle">
          best {Math.round(par)}
        </text>
      </svg>
      <figcaption className={styles.caption}>{label}</figcaption>
    </figure>
  );
}

/** The shape of how the room played, on six spokes. One series, so the title names it. */
export function Radar({ profile }: { profile: Profile[] }) {
  const size = 280;
  const c = size / 2;
  const r = 92;
  const n = profile.length;
  const point = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v] as const;
  };
  const poly = (v: (i: number) => number) =>
    profile.map((_, i) => point(i, v(i)).join(',')).join(' ');
  return (
    <figure className={styles.radar}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`How the room played: ${profile.map((p) => `${p.label.replace(/^\S+\s/, '')} ${pct(p.value)}`).join(', ')}.`}
      >
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <polygon key={k} points={poly(() => k)} className={styles.ring} />
        ))}
        {profile.map((p, i) => {
          const [x, y] = point(i, 1);
          return <line key={p.key} x1={c} y1={c} x2={x} y2={y} className={styles.ring} />;
        })}
        <polygon
          points={poly((i) => profile[i].value)}
          fill={SHAPE}
          fillOpacity={0.12}
          stroke={SHAPE}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {profile.map((p, i) => {
          const [x, y] = point(i, p.value);
          const [lx, ly] = point(i, 1.28);
          return (
            <g key={p.key}>
              <circle cx={x} cy={y} r={5} fill={SHAPE} stroke="#fff" strokeWidth={2}>
                <title>{`${p.label}: ${pct(p.value)}. ${p.hint}`}</title>
              </circle>
              {/* A bigger, invisible circle: an easier target for the tooltip. */}
              <circle cx={x} cy={y} r={14} fill="transparent">
                <title>{`${p.label}: ${pct(p.value)}. ${p.hint}`}</title>
              </circle>
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                className={styles.spoke}
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
      <details className={styles.table}>
        <summary>As a table</summary>
        <table>
          <tbody>
            {profile.map((p) => (
              <tr key={p.key}>
                <th scope="row">{p.label}</th>
                <td>{pct(p.value)}</td>
                <td>{p.hint}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
