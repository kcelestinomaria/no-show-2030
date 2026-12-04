import { useEffect, useMemo, useRef, useState } from 'react';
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
import { sfx } from './sfx';
import type { Mission, Town } from './town';
import styles from './Play.module.css';

/** One answer from the room, as recorded for the feedback session. */
export interface Decision {
  n: number;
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
}

interface DriveProps {
  town: Town;
  mode?: Mode;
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
}

type Ask =
  | { phase: 'choose'; mission: Mission }
  | { phase: 'why'; mission: Mission; outcome: Outcome }
  | { phase: 'fade'; mission: Mission; outcome: Outcome; why: string };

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

export function Drive({ town, mode = 'play', onHome, onDone }: DriveProps) {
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
  });
  const [toast, setToast] = useState<{ mission: Mission; outcome: Outcome } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [soundOn, setSoundOn] = useState(sfx.on);

  const game = useRef<GameState>(newGame(town, mode));
  const keys = useRef(new Set<string>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const particles = useRef<Particle[]>([]);
  /** Events from the room's answers, handled on the next frame. */
  const queued = useRef<GameEvent[]>([]);
  const log = useRef<Decision[]>([]);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (KEYS[key]) {
        keys.current.add(key);
        e.preventDefault();
      } else if (key === ' ' || key === 'h') {
        if (!e.repeat) honk(game.current, particles.current);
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
  }, []);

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
          setAsk({ phase: 'choose', mission: e.mission });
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
          sfx.done();
          const t = state.truck;
          particles.current.push(...confetti(t.x, t.y, reduceMotion ? 0 : 140));
          doneTimer = window.setTimeout(
            () =>
              onDoneRef.current({
                stars: game.current.starCount,
                state: game.current,
                log: log.current,
              }),
            2200,
          );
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
        if (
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
  }, [town, scenery, reduceMotion]);

  /** Applies the room's answer once the reason (and any fading) is in. */
  const commit = (mission: Mission, outcome: Outcome, why: string, letFade: boolean) => {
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

        <div className={styles.starCount} aria-label={`${hud.stars} stars`}>
          ⭐ {hud.stars}
        </div>
      </div>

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

      {ask && <AskPanel town={town} ask={ask} setAsk={setAsk} commit={commit} />}

      {!hud.moved && (
        <div className={styles.hint} aria-hidden="true">
          <span className={styles.hintKeys}>⬅️ ⬆️ ⬇️ ➡️</span>
          <span>or hold your finger 👆</span>
        </div>
      )}

      <button
        type="button"
        className={styles.horn}
        onClick={() => honk(game.current, particles.current)}
        aria-label="Honk"
      >
        📯
      </button>
    </div>
  );
}

interface AskPanelProps {
  town: Town;
  ask: Ask;
  setAsk: (a: Ask) => void;
  commit: (mission: Mission, outcome: Outcome, why: string, letFade: boolean) => void;
}

/** The room decides: show up or not, why, and whether the old way may fade. */
function AskPanel({ town, ask, setAsk, commit }: AskPanelProps) {
  const [why, setWhy] = useState('');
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
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'y') setAsk({ phase: 'why', mission, outcome: 'showed-up' });
      if (k === 'n') setAsk({ phase: 'why', mission, outcome: 'no-show' });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ask.phase, mission, setAsk]);

  const afterWhy = (outcome: Outcome, text: string) => {
    if (outcome === 'showed-up' && mission.replaces) {
      setAsk({ phase: 'fade', mission, outcome, why: text });
    } else {
      commit(mission, outcome, text, false);
    }
  };

  return (
    <div className={styles.askBackdrop}>
      <section className={styles.ask} role="dialog" aria-modal="true" aria-labelledby="ask-title">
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
            {mission.replaces && (
              <p className={styles.askNote}>
                ↻ This changes today’s “{b(mission.replaces.from).name} {mission.replaces.label}{' '}
                {b(mission.replaces.to).name}”
              </p>
            )}
            <div className={styles.askButtons}>
              <button
                ref={first}
                type="button"
                className={styles.yes}
                onClick={() => setAsk({ phase: 'why', mission, outcome: 'showed-up' })}
              >
                ✅ Show up <kbd>Y</kbd>
              </button>
              <button
                type="button"
                className={styles.no}
                onClick={() => setAsk({ phase: 'why', mission, outcome: 'no-show' })}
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
              afterWhy(ask.outcome, why);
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
                onClick={() => afterWhy(ask.outcome, '')}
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
                onClick={() => commit(mission, ask.outcome, ask.why, true)}
              >
                🍂 Let it fade
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() => commit(mission, ask.outcome, ask.why, false)}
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
