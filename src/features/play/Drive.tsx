import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { botAnswer, DEFAULTS, trustAfter, type DecisionRecord, type Infraction } from '../../model';
import { REDUCED_MOTION, useMediaQuery } from '../../lib/useMediaQuery';
import { confetti, drawFrame, makeScenery, type Camera, type Particle } from './draw';
import {
  building,
  decide,
  fade,
  newGame,
  step,
  type GameEvent,
  type GameState,
  type Input,
  type Mode,
  type Outcome,
} from './engine';
import { createPolice, RULES, type PatrolPhase } from './police';
import { formatClock, onRoad, roundClockSeconds } from './rules';
import { sfx } from './sfx';
import type { Mission, Town } from './town';
import styles from './Play.module.css';

/** One answer from the room, as recorded for the feedback session. */
export interface Decision {
  n: number;
  /** The map link id (Mission.id), so the model can find the relationship. */
  rel: string;
  /** Scania's offered share of the gain, 0 to 1. Not set when Scania decides for itself. */
  share?: number;
  /** Seconds from the offer to the final answer. */
  seconds?: number;
  /** A bot answered for this company. */
  bot?: boolean;
  decider: string;
  from: string;
  label: string;
  to: string;
  kind: Mission['status'];
  outcome: Outcome;
  why: string;
  /** The old relationship the room let fade, if any. */
  faded?: string;
}

export interface DriveResult {
  stars: number;
  state: GameState;
  log: Decision[];
  /** Driving conduct, from the police rules (room mode). */
  infractions: Infraction[];
  /** The round clock (room mode). `usedS` counts driving only: a company deciding pauses it. */
  clock?: { allowedS: number; usedS: number };
  /** Empty seats were played by bots. */
  bots: boolean;
}

interface DriveProps {
  town: Town;
  mode?: Mode;
  /** Room mode: bots answer for the companies. */
  bots?: boolean;
  onHome: () => void;
  onDone: (result: DriveResult) => void;
}

interface Hud {
  mission: number;
  carrying: boolean;
  asking: boolean;
  stars: number;
  moved: boolean;
  outcomes: GameState['outcomes'];
  /** Room mode: whole seconds left on the round clock. */
  left: number;
  fines: number;
  offRoad: boolean;
  patrol: PatrolPhase;
}

/** What was agreed in the negotiation, carried to the log. */
interface Deal {
  share?: number;
  seconds?: number;
  bot?: boolean;
}

type Ask =
  | { phase: 'offer'; mission: Mission; t0: number }
  | { phase: 'choose'; mission: Mission; t0: number; share?: number }
  | { phase: 'counter'; mission: Mission; t0: number; offered: number; counter: number }
  | { phase: 'why'; mission: Mission; outcome: Outcome; deal: Deal }
  | { phase: 'fade'; mission: Mission; outcome: Outcome; why: string; deal: Deal };

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
};

function honk(game: GameState, particles: Particle[]) {
  sfx.honk();
  const t = game.truck;
  particles.push({ x: t.x, y: t.y - 60, vx: 0, vy: -90, life: 1, color: '', text: '📯' });
}

/** Typing in the panel must not drive the truck or honk. */
function isTyping(e: KeyboardEvent): boolean {
  return e.target instanceof HTMLElement && !!e.target.closest('input, textarea, button');
}

export function Drive({ town, mode = 'play', bots = false, onHome, onDone }: DriveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useMediaQuery(REDUCED_MOTION);
  const scenery = useMemo(() => makeScenery(town), [town]);
  const [hud, setHud] = useState<Hud>({
    mission: 0,
    carrying: false,
    asking: false,
    stars: 0,
    moved: false,
    outcomes: {},
    left: roundClockSeconds(town.missions.length),
    fines: 0,
    offRoad: false,
    patrol: 'away',
  });
  const [toast, setToast] = useState<{ mission: Mission; outcome: Outcome } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [soundOn, setSoundOn] = useState(sfx.on);

  // Music plays while driving, and stops when the round ends or the screen closes.
  useEffect(() => {
    sfx.music.start();
    return () => sfx.music.stop();
  }, []);

  const game = useRef<GameState>(newGame(town, mode));
  const keys = useRef(new Set<string>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const particles = useRef<Particle[]>([]);
  /** Events from the room's answers, handled on the next frame. */
  const queued = useRef<GameEvent[]>([]);
  const log = useRef<Decision[]>([]);
  // Room mode: conduct, the round clock, and whether the horn was pressed this frame.
  const police = useRef(createPolice());
  const honked = useRef(false);
  const allowedS = useMemo(() => roundClockSeconds(town.missions.length), [town]);
  const usedS = useRef(0);
  const finished = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const doHonk = useCallback(() => {
    honked.current = true;
    honk(game.current, particles.current);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (KEYS[key]) {
        keys.current.add(key);
        e.preventDefault();
      } else if (key === ' ' || key === 'h') {
        if (!e.repeat) doHonk();
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, [doHonk]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const raf =
      window.requestAnimationFrame ??
      ((cb: FrameRequestCallback) => window.setTimeout(() => cb(performance.now()), 16));
    const caf = window.cancelAnimationFrame ?? window.clearTimeout;

    const cam: Camera = { x: game.current.truck.x, y: game.current.truck.y, zoom: 1 };
    let view = { w: 0, h: 0 };
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      view = { w: canvas.clientWidth, h: canvas.clientHeight };
      canvas.width = Math.round(view.w * dpr);
      canvas.height = Math.round(view.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cam.zoom = Math.max(0.42, Math.min(1, Math.min(view.w / 1150, view.h / 780)));
    };
    resize();
    window.addEventListener('resize', resize);

    let last = performance.now();
    let frame = 0;
    let doneTimer = 0;
    let toastTimer = 0;

    const readInput = (): Input => {
      let dx = 0;
      let dy = 0;
      for (const k of keys.current) {
        dx += KEYS[k][0];
        dy += KEYS[k][1];
      }
      if (pointer.current) {
        const t = game.current.truck;
        const tx = (t.x - cam.x) * cam.zoom + view.w / 2;
        const ty = (t.y - cam.y) * cam.zoom + view.h / 2;
        const px = pointer.current.x - tx;
        const py = pointer.current.y - ty;
        const d = Math.hypot(px, py);
        if (d > 24) {
          const pull = Math.min(1, d / 140);
          dx += (px / d) * pull;
          dy += (py / d) * pull;
        }
      }
      return { dx, dy };
    };

    const float = (x: number, y: number, text: string, life = 0.9) =>
      particles.current.push({ x, y, vx: 0, vy: -110, life, color: '', text });

    const result = (): DriveResult => ({
      stars: game.current.starCount,
      state: game.current,
      log: log.current,
      infractions: police.current.infractions(),
      clock: mode === 'room' ? { allowedS, usedS: Math.min(allowedS, usedS.current) } : undefined,
      bots,
    });

    const handle = (events: GameEvent[], state: GameState) => {
      for (const e of events) {
        if (e.type === 'star') {
          sfx.star();
          float(e.x, e.y - 20, '+1');
        } else if (e.type === 'bump') {
          sfx.bump();
          float(e.x, e.y - 30, '💫', 0.8);
        } else if (e.type === 'pickup') {
          sfx.pickup();
          const b = building(town, e.mission.from);
          particles.current.push(...confetti(b.x, b.y, reduceMotion ? 0 : 16));
        } else if (e.type === 'ask') {
          sfx.pickup();
          // Scania decides its own investments without bargaining. Everyone else is offered a deal.
          const t0 = performance.now();
          setAsk(
            e.mission.decider === 'scania'
              ? { phase: 'choose', mission: e.mission, t0 }
              : { phase: 'offer', mission: e.mission, t0 },
          );
        } else if (e.type === 'deliver' || e.type === 'refuse') {
          const b = building(town, e.mission.to);
          if (e.type === 'deliver') {
            sfx.deliver();
            particles.current.push(...confetti(b.x, b.y, reduceMotion ? 0 : 60));
          } else {
            sfx.bump();
            float(b.x, b.y - 90, '🚫', 1.4);
          }
          setToast({ mission: e.mission, outcome: e.type === 'deliver' ? 'showed-up' : 'no-show' });
          window.clearTimeout(toastTimer);
          toastTimer = window.setTimeout(() => setToast(null), 5000);
        } else if (e.type === 'done') {
          finished.current = true;
          sfx.music.stop();
          sfx.done();
          const t = state.truck;
          particles.current.push(...confetti(t.x, t.y, reduceMotion ? 0 : 140));
          doneTimer = window.setTimeout(() => onDoneRef.current(result()), 2200);
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const input = readInput();
      if (queued.current.length > 0) {
        const events = queued.current;
        queued.current = [];
        handle(events, game.current);
      }
      const { state, events } = step(town, game.current, input, dt);
      game.current = state;
      handle(events, state);

      // Room mode: the round clock runs while driving, and the police watch the driving.
      let fines = 0;
      let offRoad = false;
      let patrolPhase: PatrolPhase = 'away';
      if (mode === 'room' && !finished.current) {
        if (!state.asking) usedS.current += dt;
        const road = onRoad(town, state.truck.x, state.truck.y);
        offRoad = !road;
        const tickResult = police.current.step({
          t: state.time,
          dt,
          onRoad: road,
          speed: Math.hypot(state.truck.vx, state.truck.vy),
          collided: events.some((e) => e.type === 'bump'),
          honked: honked.current,
        });
        honked.current = false;
        patrolPhase = tickResult.patrol.phase;
        for (const inf of tickResult.infractions) {
          // A collision already makes its own bump sound.
          if (inf.kind !== 'collision') sfx.fine();
          float(
            state.truck.x,
            state.truck.y - 70,
            inf.kind === 'horn' ? '🔇' : inf.kind === 'collision' ? '🚓' : '🌱',
            1.1,
          );
        }
        if (tickResult.ticket) {
          sfx.ticket();
          float(state.truck.x, state.truck.y - 90, '🎫', 1.4);
        }
        fines = police.current.infractions().length;
        if (usedS.current >= allowedS && !state.asking) {
          // Time is up: the round ends with the deliveries made so far.
          finished.current = true;
          sfx.music.stop();
          sfx.done();
          doneTimer = window.setTimeout(() => onDoneRef.current(result()), 1200);
        }
      }

      particles.current = particles.current.filter((p) => {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (!p.text) p.vy += 700 * dt;
        return p.life > 0;
      });

      // The camera follows the truck, looking a little ahead.
      const k = Math.min(1, dt * 4);
      cam.x += (state.truck.x + state.truck.vx * 0.35 - cam.x) * k;
      cam.y += (state.truck.y + state.truck.vy * 0.35 - cam.y) * k;

      drawFrame(ctx, town, state, scenery, particles.current, cam, view);

      setHud((h) => {
        const moved = h.moved || Math.hypot(input.dx, input.dy) > 0.1;
        const left = Math.max(0, Math.ceil(allowedS - usedS.current));
        if (
          h.left === left &&
          h.fines === fines &&
          h.offRoad === offRoad &&
          h.patrol === patrolPhase &&
          h.mission === state.mission &&
          h.carrying === state.carrying &&
          h.asking === state.asking &&
          h.stars === state.starCount &&
          h.moved === moved &&
          h.outcomes === state.outcomes
        ) {
          return h;
        }
        return {
          mission: state.mission,
          carrying: state.carrying,
          asking: state.asking,
          stars: state.starCount,
          moved,
          outcomes: state.outcomes,
          left,
          fines,
          offRoad,
          patrol: patrolPhase,
        };
      });
      frame = raf(tick);
    };
    frame = raf(tick);

    return () => {
      caf(frame);
      window.clearTimeout(doneTimer);
      window.clearTimeout(toastTimer);
      window.removeEventListener('resize', resize);
    };
  }, [town, scenery, reduceMotion, mode, allowedS, bots]);

  /** Applies the room's answer once the reason (and any fading) is in. */
  const commit = (
    mission: Mission,
    outcome: Outcome,
    why: string,
    letFade: boolean,
    deal: Deal = {},
  ) => {
    const decided = decide(town, game.current, outcome);
    let state = decided.state;
    if (letFade && mission.replaces) state = fade(state, mission.replaces.id);
    game.current = state;
    queued.current.push(...decided.events);
    const name = (id: string) => building(town, id).name;
    log.current = [
      ...log.current,
      {
        n: log.current.length + 1,
        rel: mission.id,
        share: deal.share,
        seconds: deal.seconds,
        bot: deal.bot,
        decider: name(mission.decider),
        from: name(mission.from),
        label: mission.label,
        to: name(mission.to),
        kind: mission.status,
        outcome,
        why: why.trim(),
        faded:
          letFade && mission.replaces
            ? `${name(mission.replaces.from)} ${mission.replaces.label} ${name(mission.replaces.to)}`
            : undefined,
      },
    ];
    setAsk(null);
  };

  // Music is quieter while a company decides, and faster in the last 30 seconds.
  const asking = ask !== null;
  useEffect(() => sfx.music.duck(asking), [asking]);
  const hurrying = mode === 'room' && hud.left <= 30 && hud.left > 0;
  useEffect(() => {
    sfx.music.hurry(hurrying);
    if (hurrying) sfx.lastCall();
  }, [hurrying]);
  const chased = hud.patrol === 'chasing';
  useEffect(() => {
    if (chased) sfx.siren();
  }, [chased]);

  const mission = town.missions[hud.mission];
  const goal = mission ? building(town, hud.carrying ? mission.to : mission.from) : null;
  const total = town.missions.length;
  const room = mode === 'room';

  const setPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const dotClass = (m: Mission, i: number) => {
    if (i >= hud.mission) return styles.dot;
    return hud.outcomes[m.id] === 'no-show' ? styles.dotNo : styles.dotOn;
  };

  return (
    <div className={styles.drive}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="Truck Town. Drive the truck with the arrow keys, or hold your finger where you want to go."
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setPointer(e);
        }}
        onPointerMove={(e) => {
          if (pointer.current) setPointer(e);
        }}
        onPointerUp={() => (pointer.current = null)}
        onPointerCancel={() => (pointer.current = null)}
      />

      <div className={styles.hudTop}>
        <div className={styles.hudButtons}>
          <button
            type="button"
            className={styles.round}
            onClick={onHome}
            aria-label="Back to towns"
          >
            🏠
          </button>
          <button
            type="button"
            className={styles.round}
            aria-label={soundOn ? 'Sound off' : 'Sound on'}
            aria-pressed={soundOn}
            onClick={() => {
              sfx.toggle();
              setSoundOn(sfx.on);
              if (sfx.on) sfx.music.start();
            }}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
        </div>

        <div className={styles.mission} aria-live="polite">
          {goal ? (
            <>
              <span className={styles.missionIcon} aria-hidden="true">
                {hud.carrying ? '🚚📦' : '📦'}
              </span>
              <span>
                {hud.asking ? (
                  <>
                    Waiting for{' '}
                    <strong>
                      {building(town, mission.decider).emoji} {building(town, mission.decider).name}
                    </strong>
                  </>
                ) : (
                  <>
                    {hud.carrying ? 'Bring it to ' : 'Get the box at '}
                    <strong>
                      {goal.emoji} {goal.name}
                    </strong>
                    {room && hud.carrying && (
                      <span className={styles.missionWho}>
                        {' '}
                        · {building(town, mission.decider).emoji}{' '}
                        {building(town, mission.decider).name} decides
                      </span>
                    )}
                  </>
                )}
              </span>
            </>
          ) : (
            <span>🎉 All done!</span>
          )}
          <span className={styles.dots} aria-label={`${hud.mission} of ${total} boxes delivered`}>
            {town.missions.map((m, i) => (
              <span key={m.id} className={dotClass(m, i)} />
            ))}
          </span>
        </div>

        <div className={styles.hudRight}>
          <div className={styles.starCount} aria-label={`${hud.stars} stars`}>
            ⭐ {hud.stars}
          </div>
          {room && (
            <div
              className={hud.left <= 30 ? styles.clockLow : styles.clock}
              aria-label={`${formatClock(hud.left)} left on the round clock`}
              title="Round clock. It stops while a company decides."
            >
              ⏱ {formatClock(hud.left)}
            </div>
          )}
          {room && hud.fines > 0 && (
            <div
              className={styles.fines}
              aria-label={`${hud.fines} fines`}
              title="Fines from the police: grass, bumps and horn spam. They take a little off the score."
            >
              🚓 {hud.fines}
            </div>
          )}
        </div>
      </div>

      {room && hud.patrol === 'chasing' && (
        <div className={styles.patrol} role="alert">
          🚓 Pull over! Stop the truck for {RULES.stopFor} seconds.
        </div>
      )}
      {room && hud.patrol !== 'chasing' && hud.offRoad && !ask && (
        <div className={styles.grassHint} aria-live="polite">
          🌱 Back on the road!
        </div>
      )}

      {toast && !ask && (
        <div className={toast.outcome === 'no-show' ? styles.toastNo : styles.toast} role="status">
          <div className={styles.toastRoute}>
            <span>
              {building(town, toast.mission.from).emoji} {building(town, toast.mission.from).name}
            </span>
            <span aria-hidden="true">➜</span>
            <span>
              {building(town, toast.mission.to).emoji} {building(town, toast.mission.to).name}
            </span>
          </div>
          <div className={styles.toastLabel}>“{toast.mission.label}”</div>
          {toast.outcome === 'no-show' ? (
            <span className={styles.chipNo}>🚫 No-show: the road stays broken</span>
          ) : (
            <span className={toast.mission.status === 'new' ? styles.chipNew : styles.chipChanged}>
              {toast.mission.status === 'new' ? '＋ New connection!' : '↻ Connection changed!'}
            </span>
          )}
        </div>
      )}

      {ask && (
        <AskPanel
          town={town}
          ask={ask}
          setAsk={setAsk}
          commit={commit}
          bots={bots}
          history={() => log.current.map(toRecord)}
        />
      )}

      {!hud.moved && (
        <div className={styles.hint} aria-hidden="true">
          <span className={styles.hintKeys}>⬅️ ⬆️ ⬇️ ➡️</span>
          <span>or hold your finger 👆</span>
        </div>
      )}

      <button type="button" className={styles.horn} onClick={doHonk} aria-label="Honk">
        📯
      </button>
    </div>
  );
}

/** A logged answer, as the model's run log would hold it. */
function toRecord(d: Decision): DecisionRecord {
  return {
    rel: d.rel,
    decider: d.decider,
    showedUp: d.outcome === 'showed-up',
    share: d.share,
    seconds: d.seconds,
    faded: d.faded !== undefined,
  };
}

interface AskPanelProps {
  town: Town;
  ask: Ask;
  setAsk: (a: Ask) => void;
  commit: (mission: Mission, outcome: Outcome, why: string, letFade: boolean, deal?: Deal) => void;
  bots: boolean;
  history: () => DecisionRecord[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const seconds = (t0: number) => Math.round(((performance.now() - t0) / 1000) * 10) / 10;

/** Counts down the shot clock for a negotiation. Late is shown, not punished by the panel. */
function ShotClock({ t0 }: { t0: number }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.ceil(DEFAULTS.shotClockS - (now - t0) / 1000);
  return (
    <p
      className={left > 0 ? styles.shot : styles.shotLate}
      title="Quick answers build trust. Slow ones lose a little."
    >
      {left > 0 ? `⏱ ${left}s` : '⏱ Slow answers lose trust'}
    </p>
  );
}

/** The negotiation, then the room decides: show up or not, why, and whether the old way may fade. */
export function AskPanel({ town, ask, setAsk, commit, bots, history }: AskPanelProps) {
  const [why, setWhy] = useState('');
  const [offer, setOffer] = useState(50);
  const first = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { mission } = ask;
  const b = (id: string) => building(town, id);
  const decider = b(mission.decider);

  useEffect(() => {
    if (ask.phase === 'why') input.current?.focus();
    else first.current?.focus();
  }, [ask.phase]);

  // Y and N answer the first question, for a facilitator at the keyboard.
  useEffect(() => {
    if (ask.phase !== 'choose') return;
    const { t0, share } = ask;
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const deal = { share, seconds: seconds(t0) };
      if (k === 'y') setAsk({ phase: 'why', mission, outcome: 'showed-up', deal });
      if (k === 'n') setAsk({ phase: 'why', mission, outcome: 'no-show', deal });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ask, mission, setAsk]);

  const afterWhy = (outcome: Outcome, text: string, deal: Deal) => {
    if (outcome === 'showed-up' && mission.replaces && !deal.bot) {
      setAsk({ phase: 'fade', mission, outcome, why: text, deal });
    } else {
      commit(mission, outcome, text, false, deal);
    }
  };

  /** Scania has made its offer. A bot answers at once; a person answers out loud. */
  const makeOffer = (t0: number) => {
    const share = offer / 100;
    sfx.offer();
    if (!bots) {
      setAsk({ phase: 'choose', mission, t0, share });
      return;
    }
    const answer = botAnswer({ rel: mission.id, share }, trustAfter(history()));
    const deal: Deal = { share, seconds: seconds(t0), bot: true };
    if (answer.showUp) commit(mission, 'showed-up', '', false, deal);
    else if (answer.counter !== undefined) {
      sfx.counter();
      setAsk({ phase: 'counter', mission, t0, offered: share, counter: answer.counter });
    } else commit(mission, 'no-show', 'Too greedy', false, deal);
  };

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
            <p className={styles.askLink}>
              <span>
                {b(mission.from).emoji} {b(mission.from).name}
              </span>
              <strong>{mission.label}</strong>
              <span>
                {b(mission.to).emoji} {b(mission.to).name}
              </span>
            </p>
            <label className={styles.offer} htmlFor="offer">
              <span>
                Scania keeps <strong>{offer}%</strong> of the gain
              </span>
              <input
                id="offer"
                type="range"
                min={10}
                max={90}
                step={5}
                value={offer}
                onChange={(e) => setOffer(Number(e.target.value))}
                aria-valuetext={`Scania keeps ${offer} percent, ${decider.name} gets ${100 - offer}`}
              />
              <span className={styles.offerSplit}>
                {decider.emoji} {decider.name} gets {100 - offer}%
              </span>
            </label>
            <ShotClock t0={ask.t0} />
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

        {ask.phase === 'counter' && (
          <>
            <span className={styles.askEmoji} aria-hidden="true">
              🤖
            </span>
            <h2 id="ask-title" className={styles.askTitle}>
              {decider.name} says: too much.
            </h2>
            <p className={styles.askLink}>
              <span>
                They counter: Scania keeps <strong>{pct(ask.counter)}</strong>
              </span>
            </p>
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() =>
                  commit(mission, 'showed-up', '', false, {
                    share: ask.counter,
                    seconds: seconds(ask.t0),
                    bot: true,
                  })
                }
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
                    bot: true,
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
            <p className={styles.askLink}>
              <span>
                {b(mission.from).emoji} {b(mission.from).name}
              </span>
              <strong>{mission.label}</strong>
              <span>
                {b(mission.to).emoji} {b(mission.to).name}
              </span>
            </p>
            {ask.share !== undefined && (
              <p className={styles.askNote}>Scania asks to keep {pct(ask.share)} of the gain.</p>
            )}
            {mission.replaces && (
              <p className={styles.askNote}>
                ↻ This changes today’s “{b(mission.replaces.from).name} {mission.replaces.label}{' '}
                {b(mission.replaces.to).name}”
              </p>
            )}
            <ShotClock t0={ask.t0} />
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
