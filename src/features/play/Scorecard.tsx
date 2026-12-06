import { useMemo } from 'react';
import type { Option } from '../../domain/types';
import { band, buildContext, scoreRun, type RunLog } from '../../model';
import type { Decision } from './Drive';
import { nameFor, type Town } from './town';
import styles from './Play.module.css';

// The room's score from the Relational Decoupling Index (src/model). It leads with the gap
// between profit and planet, then the number. Detail sits behind one "How is this scored?".

/** The model's run log, from what the room answered. Missions are delivered in order. */
export function toRunLog(option: Option, town: Town, log: Decision[]): RunLog {
  return {
    optionId: option.id,
    decisions: log.map((d, i) => {
      const m = town.missions[i];
      return {
        rel: m.id,
        decider: m.decider,
        showedUp: d.outcome === 'showed-up',
        faded: d.faded !== undefined,
        why: d.why || undefined,
      };
    }),
    infractions: [],
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Bar({ label, value, kind }: { label: string; value: number; kind: 'profit' | 'planet' }) {
  return (
    <div className={styles.scoreRow}>
      <span>{label}</span>
      <span className={styles.scoreTrack} aria-hidden="true">
        <span
          className={kind === 'profit' ? styles.scoreProfit : styles.scorePlanet}
          style={{ width: pct(value) }}
        />
      </span>
      <strong>{pct(value)}</strong>
    </div>
  );
}

export function Scorecard({ option, town, log }: { option: Option; town: Town; log: Decision[] }) {
  const { score, range } = useMemo(() => {
    const ctx = buildContext(option);
    const run = toRunLog(option, town, log);
    return { score: scoreRun(ctx, run), range: band(ctx, run) };
  }, [option, town, log]);

  return (
    <section className={styles.logCard} aria-labelledby="score-title">
      <h2 id="score-title" className={styles.mapTitle}>
        Profit and planet, together
      </h2>
      <Bar label="Profit" value={score.profitIndex} kind="profit" />
      <Bar label="Planet" value={score.planetIndex} kind="planet" />

      <p className={styles.scoreBig}>
        {Math.round(score.rdi)} <small>out of 100</small>
      </p>
      {score.keystone && (
        <p className={styles.scoreLine}>
          🔑 Most of it rests on <strong>{nameFor(score.keystone.actorId)}</strong> showing up.
        </p>
      )}

      <details className={styles.scoreMore}>
        <summary>How is this scored?</summary>
        <p>
          Likely {Math.round(range.low)} to {Math.round(range.high)}. The best this town allows is{' '}
          {Math.round(score.par)}, and this room reached {pct(score.parShare)} of it.
        </p>
        <p>
          Each company that shows up adds profit and planet value to the roads it builds. Roads last
          longer when the company trusts Scania, and some depend on events that may not arrive.
          Profit and planet are combined so that one cannot make up for a zero in the other.
        </p>
        <p>It is a model-implied index, not a forecast. Most of its numbers are team judgement.</p>
      </details>
    </section>
  );
}
