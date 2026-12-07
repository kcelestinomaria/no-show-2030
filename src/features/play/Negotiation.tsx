import { useEffect, useRef, useState } from 'react';
import {
  acceptChance,
  botAnswer,
  DEFAULTS,
  fairShare,
  trustAfter,
  type DecisionRecord,
} from '../../model';
import { building, type Outcome } from './engine';
import type { Who } from './live';
import { sfx } from './sfx';
import type { Mission, Town } from './town';
import styles from './Play.module.css';

// N21: the negotiation at each drop-off. Scania offers a share of the gain; the company
// accepts, counters or refuses, and says why. One signal per fact (a face for how the offer
// lands), with the numbers behind it on hover.

/** What was agreed in the negotiation, carried to the log. */
export interface Deal {
  share?: number;
  seconds?: number;
  bot?: boolean;
}

export type Ask =
  /** Scania chooses its offer. */
  | { phase: 'offer'; mission: Mission; t0: number }
  /** The company answers at this screen (or Scania decides about its own investment). */
  | { phase: 'choose'; mission: Mission; t0: number; share?: number }
  /** The company answers on its own device. */
  | { phase: 'remote'; mission: Mission; t0: number; share: number }
  /** The company, at this screen, names the share it would accept. */
  | { phase: 'propose'; mission: Mission; t0: number; share: number }
  /** The company came back with a counter. Scania takes it or walks away. */
  | {
      phase: 'counter';
      mission: Mission;
      t0: number;
      offered: number;
      counter: number;
      who: Who;
      why?: string;
    }
  | { phase: 'why'; mission: Mission; outcome: Outcome; deal: Deal }
  | { phase: 'fade'; mission: Mission; outcome: Outcome; why: string; deal: Deal };

export type Commit = (
  mission: Mission,
  outcome: Outcome,
  why: string,
  letFade: boolean,
  deal?: Deal,
) => void;

export interface AskPanelProps {
  town: Town;
  ask: Ask;
  setAsk: (a: Ask) => void;
  commit: Commit;
  /** Bots answer for every company. Ignored when `who` is given. */
  bots?: boolean;
  /** Who answers for the company deciding now. */
  who?: Who;
  history: () => DecisionRecord[];
  /** Game seconds now, to time the answer. Defaults to the wall clock. */
  now?: () => number;
  /** Seconds left on the shot clock. Leave out to hide it. */
  shotLeft?: number;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const wallClock = () => performance.now() / 1000;

/** How an offer is likely to land, as one face and a few words. The numbers are on hover. */
export function mood(chance: number): { face: string; words: string } {
  if (chance >= 0.7) return { face: '😊', words: 'Likely yes' };
  if (chance >= 0.4) return { face: '😐', words: 'Could go either way' };
  return { face: '😠', words: 'Likely no' };
}

function ShotClock({ left }: { left: number }) {
  const s = Math.ceil(left);
  return (
    <p
      className={s > 0 ? styles.shot : styles.shotLate}
      title="The round clock waits for 20 seconds. After that it runs again, and slow answers cost a little trust."
      aria-live="off"
    >
      {s > 0 ? `⏱ ${s}s to decide` : '⏱ Over time: the round clock is running'}
    </p>
  );
}

function Route({ town, mission }: { town: Town; mission: Mission }) {
  const b = (id: string) => building(town, id);
  return (
    <p className={styles.askLink}>
      <span>
        {b(mission.from).emoji} {b(mission.from).name}
      </span>
      <strong>{mission.label}</strong>
      <span>
        {b(mission.to).emoji} {b(mission.to).name}
      </span>
    </p>
  );
}

/** The share slider, with a mark at the fair split. */
function ShareSlider({
  id,
  value,
  onChange,
  label,
  partner,
}: {
  id: string;
  value: number;
  onChange: (v: number) => void;
  label: string;
  partner: string;
}) {
  const fair = Math.round(fairShare(DEFAULTS) * 100);
  const fairAt = ((fair - 10) / 80) * 100;
  return (
    <label className={styles.offer} htmlFor={id}>
      <span>
        {label} <strong>{value}%</strong> of the gain
      </span>
      <span className={styles.sliderWrap}>
        <input
          id={id}
          type="range"
          min={10}
          max={90}
          step={5}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`Scania keeps ${value} percent, ${partner} gets ${100 - value}`}
        />
        <span
          className={styles.fairMark}
          style={{ left: `${fairAt}%` }}
          title={`A fair split: Scania keeps about ${fair}%`}
          aria-hidden="true"
        >
          ⚖️
        </span>
      </span>
      <span className={styles.offerSplit}>
        {partner} gets {100 - value}%
      </span>
    </label>
  );
}

/** The negotiation, then the room decides: show up or not, why, and whether the old way may fade. */
export function AskPanel({
  town,
  ask,
  setAsk,
  commit,
  bots = false,
  who: whoProp,
  history,
  now = wallClock,
  shotLeft,
}: AskPanelProps) {
  const [why, setWhy] = useState('');
  const [offer, setOffer] = useState(50);
  const [proposal, setProposal] = useState(50);
  const first = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { mission } = ask;
  const b = (id: string) => building(town, id);
  const decider = b(mission.decider);
  const who: Who = whoProp ?? (bots ? 'bot' : 'here');
  const seconds = (t0: number) => Math.round((now() - t0) * 10) / 10;

  useEffect(() => {
    if (ask.phase === 'why') input.current?.focus();
    else first.current?.focus();
  }, [ask.phase]);

  // Y, N and C answer the first question, for a facilitator at the keyboard.
  useEffect(() => {
    if (ask.phase !== 'choose') return;
    const { t0, share } = ask;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      const k = e.key.toLowerCase();
      const deal = { share, seconds: seconds(t0) };
      if (k === 'y') setAsk({ phase: 'why', mission, outcome: 'showed-up', deal });
      if (k === 'n') setAsk({ phase: 'why', mission, outcome: 'no-show', deal });
      if (k === 'c' && share !== undefined) {
        setProposal(Math.round(fairShare(DEFAULTS) * 20) * 5);
        setAsk({ phase: 'propose', mission, t0, share });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // `seconds` only reads the clock; it is safe to leave out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, mission, setAsk]);

  const afterWhy = (outcome: Outcome, text: string, deal: Deal) => {
    if (outcome === 'showed-up' && mission.replaces && !deal.bot) {
      setAsk({ phase: 'fade', mission, outcome, why: text, deal });
    } else {
      commit(mission, outcome, text, false, deal);
    }
  };

  /** Scania has made its offer. A bot answers at once; a person answers here or on their device. */
  const makeOffer = (t0: number) => {
    const share = offer / 100;
    sfx.offer();
    if (who === 'here') {
      setAsk({ phase: 'choose', mission, t0, share });
      return;
    }
    if (who === 'remote') {
      setAsk({ phase: 'remote', mission, t0, share });
      return;
    }
    const answer = botAnswer({ rel: mission.id, share }, trustAfter(history()));
    const deal: Deal = { share, seconds: seconds(t0), bot: true };
    if (answer.showUp) commit(mission, 'showed-up', '', false, deal);
    else if (answer.counter !== undefined) {
      sfx.counter();
      setAsk({
        phase: 'counter',
        mission,
        t0,
        offered: share,
        counter: answer.counter,
        who: 'bot',
      });
    } else commit(mission, 'no-show', 'Too greedy', false, deal);
  };

  const trust = trustAfter(history());
  const chance = acceptChance(offer / 100, trust, DEFAULTS);
  const feel = mood(chance);

  return (
    <div className={styles.askBackdrop}>
      <section className={styles.ask} role="dialog" aria-modal="true" aria-labelledby="ask-title">
        {ask.phase === 'offer' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              🤝
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              What does Scania offer {decider.name}?
            </h2>
            <Route town={town} mission={mission} />
            <ShareSlider
              id="offer"
              value={offer}
              onChange={setOffer}
              label="Scania keeps"
              partner={`${decider.emoji} ${decider.name}`}
            />
            <p
              className={styles.mood}
              title={`Chance a typical ${decider.name} says yes: ${pct(chance)}. Trust in Scania so far: ${pct(trust)}. The ⚖️ marks a fair split.`}
            >
              <span aria-hidden="true">{feel.face}</span> {feel.words}
            </p>
            {shotLeft !== undefined && <ShotClock left={shotLeft} />}
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() => makeOffer(ask.t0)}
              >
                Make the offer
              </button>
            </div>
          </>
        )}

        {ask.phase === 'remote' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              📲
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              Waiting for {decider.name}…
            </h2>
            <Route town={town} mission={mission} />
            <p className={styles.askNote}>
              Scania offered to keep {pct(ask.share)}. {decider.name} answers on their own screen.
            </p>
            {shotLeft !== undefined && <ShotClock left={shotLeft} />}
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.skip}
                onClick={() => setAsk({ phase: 'choose', mission, t0: ask.t0, share: ask.share })}
              >
                Answer here instead
              </button>
            </div>
          </>
        )}

        {ask.phase === 'propose' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              {decider.emoji}
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {decider.name}: what would you accept?
            </h2>
            <ShareSlider
              id="counter"
              value={proposal}
              onChange={setProposal}
              label="Scania may keep"
              partner={`${decider.emoji} ${decider.name}`}
            />
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() => {
                  sfx.counter();
                  setAsk({
                    phase: 'counter',
                    mission,
                    t0: ask.t0,
                    offered: ask.share,
                    counter: proposal / 100,
                    who: 'here',
                  });
                }}
              >
                Send the counter
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() => setAsk({ phase: 'choose', mission, t0: ask.t0, share: ask.share })}
              >
                Back
              </button>
            </div>
          </>
        )}

        {ask.phase === 'counter' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              {ask.who === 'bot' ? '🤖' : decider.emoji}
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {decider.name} says: too much.
            </h2>
            <p className={styles.askLink}>
              <span>
                They counter: Scania keeps <strong>{pct(ask.counter)}</strong>
              </span>
            </p>
            {ask.why && <p className={styles.askHint}>“{ask.why}”</p>}
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() => {
                  const deal: Deal = {
                    share: ask.counter,
                    seconds: seconds(ask.t0),
                    bot: ask.who === 'bot' || undefined,
                  };
                  if (ask.who === 'here')
                    setAsk({ phase: 'why', mission, outcome: 'showed-up', deal });
                  else commit(mission, 'showed-up', ask.why ?? '', false, deal);
                }}
              >
                🤝 Take it
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() =>
                  commit(mission, 'no-show', 'Walked away from the counter', false, {
                    share: ask.offered,
                    seconds: seconds(ask.t0),
                    bot: ask.who === 'bot' || undefined,
                  })
                }
              >
                Walk away
              </button>
            </div>
          </>
        )}

        {ask.phase === 'choose' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              {decider.emoji}
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {decider.name}, will you show up?
            </h2>
            <Route town={town} mission={mission} />
            {ask.share !== undefined && (
              <p className={styles.askNote}>
                Scania asks to keep {pct(ask.share)} of the gain. You get {pct(1 - ask.share)}.
              </p>
            )}
            {mission.replaces && (
              <p className={styles.askNote}>
                ↻ This changes today’s “{b(mission.replaces.from).name} {mission.replaces.label}{' '}
                {b(mission.replaces.to).name}”
              </p>
            )}
            {shotLeft !== undefined && <ShotClock left={shotLeft} />}
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() =>
                  setAsk({
                    phase: 'why',
                    mission,
                    outcome: 'showed-up',
                    deal: { share: ask.share, seconds: seconds(ask.t0) },
                  })
                }
              >
                ✅ Show up <kbd>Y</kbd>
              </button>
              {ask.share !== undefined && (
                <button
                  type="button"
                  className={styles.skip}
                  onClick={() => {
                    setProposal(Math.round(fairShare(DEFAULTS) * 20) * 5);
                    setAsk({ phase: 'propose', mission, t0: ask.t0, share: ask.share! });
                  }}
                >
                  🔁 Counter <kbd>C</kbd>
                </button>
              )}
              <button
                type="button"
                className={styles.no}
                onClick={() =>
                  setAsk({
                    phase: 'why',
                    mission,
                    outcome: 'no-show',
                    deal: { share: ask.share, seconds: seconds(ask.t0) },
                  })
                }
              >
                🚫 No-show <kbd>N</kbd>
              </button>
            </div>
            <p className={styles.askHint}>Ask whoever holds the {decider.name} card.</p>
          </>
        )}

        {ask.phase === 'why' && (
          <form
            className={styles.askForm}
            onSubmit={(e) => {
              e.preventDefault();
              afterWhy(ask.outcome, why, ask.deal);
            }}
          >
            <span className={styles.askEmoji} aria-hidden="true">
              {ask.outcome === 'showed-up' ? '✅' : '🚫'}
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {decider.name}: why?
            </h2>
            <label className={styles.askHint} htmlFor="ask-why">
              One sentence, in their words. You can skip.
            </label>
            <input
              id="ask-why"
              ref={input}
              className={styles.askInput}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              autoComplete="off"
              maxLength={200}
            />
            <div className={styles.askButtons}>
              <button type="submit" className={styles.yes}>
                Save
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() => afterWhy(ask.outcome, '', ask.deal)}
              >
                Skip
              </button>
            </div>
          </form>
        )}

        {ask.phase === 'fade' && mission.replaces && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              🍂
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {b(mission.replaces.from).emoji} {b(mission.replaces.from).name}, will you let the old
              way go?
            </h2>
            <p className={styles.askLink}>
              <span>
                {b(mission.replaces.from).emoji} {b(mission.replaces.from).name}
              </span>
              <strong>{mission.replaces.label}</strong>
              <span>
                {b(mission.replaces.to).emoji} {b(mission.replaces.to).name}
              </span>
            </p>
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.fade}
                onClick={() => commit(mission, ask.outcome, ask.why, true, ask.deal)}
              >
                🍂 Let it fade
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() => commit(mission, ask.outcome, ask.why, false, ask.deal)}
              >
                🔒 Keep it
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
