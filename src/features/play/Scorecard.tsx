import { useEffect, useMemo } from 'react';
import type { Option } from '../../domain/types';
import { band, buildContext, scoreRun, type RunLog, type Score } from '../../model';
import { Celebrate } from './Celebrate';
import type { DriveResult } from './Drive';
import { sfx } from './sfx';
import { ParChart, profileOf, Radar, TensionGauge, useCountUp } from './ScoreVisuals';
import { nameFor } from './town';
import styles from './Play.module.css';
import visual from './Score.module.css';

// The room's score from the Relational Decoupling Index (src/model). It leads with the gap
// between profit and planet, then the number. Detail sits behind one "How is this scored?".

/** The model's run log, from what the room answered, drove and how long it took. */
export function toRunLog(option: Option, result: DriveResult): RunLog {
  return {
    optionId: option.id,
    decisions: result.log.map((d) => ({
      rel: d.rel,
      // The model takes the real decider from the town. This is only a placeholder.
      decider: '',
      showedUp: d.outcome === 'showed-up',
      share: d.share,
      seconds: d.seconds,
      faded: d.faded !== undefined,
      why: d.why || undefined,
    })),
    infractions: result.infractions,
    clock: result.clock,
  };
}

/** A win: the room reached at least 60% of the best this town allows. */
export const WIN_AT = 0.6;
export const isWin = (score: Score) => score.rdi > 0 && score.parShare >= WIN_AT;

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

const AWARD: Record<string, { emoji: string; name: string }> = {
  'clean-driver': { emoji: '🧼', name: 'Clean Driver' },
  'ghost-of-2030': { emoji: '👻', name: 'Ghost of 2030' },
  'fair-dealer': { emoji: '⚖️', name: 'Fair Dealer' },
  'hard-bargainer': { emoji: '💪', name: 'Hard Bargainer' },
};

export function Scorecard({
  option,
  result,
  place,
}: {
  option: Option;
  result: DriveResult;
  /** Where this run sits on the leaderboard for its town. */
  place?: { n: number; of: number };
}) {
  const { score, range } = useMemo(() => {
    const ctx = buildContext(option);
    const run = toRunLog(option, result);
    return { score: scoreRun(ctx, run), range: band(ctx, run) };
  }, [option, result]);

  const win = isWin(score);
  const shown = useCountUp(Math.round(score.rdi));
  const profile = useMemo(() => profileOf(score), [score]);
  // One sound per result: a fanfare for a win, a gentle resolve otherwise.
  useEffect(() => {
    if (win) sfx.win();
    else sfx.soft();
  }, [win]);

  return (
    <section className={styles.logCard} aria-labelledby="score-title">
      {win && <Celebrate />}
      <h2 id="score-title" className={styles.mapTitle}>
        {win && '🎉 '}Profit and planet, together
      </h2>
      <TensionGauge profit={score.profitIndex} planet={score.planetIndex} />
      <Bar label="Profit" value={score.profitIndex} kind="profit" />
      <Bar label="Planet" value={score.planetIndex} kind="planet" />

      <p className={styles.scoreBig} aria-label={`${Math.round(score.rdi)} out of 100`}>
        {Math.round(shown)} <small>out of 100</small>
      </p>
      <p className={styles.scoreLine}>{pct(score.parShare)} of the best this town allows</p>
      {place && (
        <p className={visual.place}>
          🏆 Number {place.n} of {place.of} {place.of === 1 ? 'room' : 'rooms'} in this town
        </p>
      )}
      <div className={visual.visuals}>
        <ParChart rdi={score.rdi} par={score.par} low={range.low} high={range.high} />
        <Radar profile={profile} />
      </div>
      {score.keystone && (
        <p className={styles.scoreLine}>
          🔑 Most of it rests on <strong>{nameFor(score.keystone.actorId)}</strong> showing up.
        </p>
      )}

      {score.awards.length > 0 && (
        <ul className={styles.awards} aria-label="Awards">
          {score.awards.map((a) => (
            <li key={a.id} title={a.detail}>
              {AWARD[a.id].emoji} {AWARD[a.id].name}
              {a.to !== 'room' && ` · ${nameFor(a.to)}`}
            </li>
          ))}
        </ul>
      )}
      {(result.infractions.length > 0 || score.timeBonus > 0) && (
        <p className={styles.scoreLine}>
          {result.infractions.length > 0 &&
            `🚓 ${result.infractions.length} ${result.infractions.length === 1 ? 'fine' : 'fines'} took ${Math.round((1 - score.conduct) * 100)}% off. `}
          {score.timeBonus > 0 && `⏱ Time left added ${score.timeBonus.toFixed(1)}.`}
        </p>
      )}

      <details className={styles.scoreMore}>
        <summary>How is this scored?</summary>
        <p>
          Likely {Math.round(range.low)} to {Math.round(range.high)}. The best this town allows is{' '}
          {Math.round(score.par)} out of 100, because some of the events it relies on may not
          arrive.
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
