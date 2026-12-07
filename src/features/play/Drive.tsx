import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DecisionRecord, Infraction } from '../../model';
import { REDUCED_MOTION, useMediaQuery } from '../../lib/useMediaQuery';
import { confetti, drawFrame, makeScenery, type Camera, type Particle } from './draw';
import {
  building,
  decide,
  fade,
  newGame,
  pause,
  shotLeft,
  step,
  timeLeft,
  type GameEvent,
  type GameState,
  type Input,
  type Mode,
  type Outcome,
} from './engine';
import type { LiveAsk, LiveLink, RemoteAnswer, Who } from './live';
import { AskPanel, type Ask, type Deal } from './Negotiation';
import { createPolice, RULES, type PatrolPhase } from './police';
import { formatClock, roundClockSeconds } from './rules';
import { sfx } from './sfx';
import type { Mission, Town } from './town';
import styles from './Play.module.css';

// The driving screen: the canvas, the HUD, and the negotiation at each drop-off. The rules
// are in engine.ts; this file turns keys and taps into input, and events into sound and sparkle.

export { AskPanel } from './Negotiation';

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
  /** The round clock (room mode). A company deciding pauses it, for the shot clock only. */
  clock?: { allowedS: number; usedS: number };
  /** Empty seats were played by bots. */
  bots: boolean;
}

interface DriveProps {
  town: Town;
  mode?: Mode;
  /** Room mode: bots answer for the companies. */
  bots?: boolean;
  /** Room mode: who answers for each company. Overrides `bots`. */
  seat?: (actorId: string) => Who;
  /** Room mode: share the game with the room's other screens. */
  link?: LiveLink;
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
  /** Whole seconds left on the shot clock while a company decides. */
  shot: number;
  fines: number;
  offRoad: boolean;
  patrol: PatrolPhase;
  paused: boolean;
}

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

/** Typing in the panel must not drive the truck or honk. */
function isTyping(e: KeyboardEvent): boolean {
  return e.target instanceof HTMLElement && !!e.target.closest('input, textarea, button');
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

/** The negotiation as other screens see it. */
function liveAsk(ask: Ask | null): LiveAsk | null {
  if (!ask) return null;
  const base = { rel: ask.mission.id, decider: ask.mission.decider };
  if (ask.phase === 'offer') return { ...base, phase: 'offer' };
  if (ask.phase === 'remote') return { ...base, phase: 'waiting', share: ask.share };
  if (ask.phase === 'counter')
    return { ...base, phase: 'deciding', share: ask.offered, counter: ask.counter };
  if (ask.phase === 'choose' || ask.phase === 'propose')
    return { ...base, phase: 'deciding', share: ask.share };
  return { ...base, phase: 'deciding', share: ask.deal.share };
}

const PUBLISH_EVERY_MS = 150;

export function Drive({
  town,
  mode = 'play',
  bots = false,
  seat,
  link,
  onHome,
  onDone,
}: DriveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useMediaQuery(REDUCED_MOTION);
  const scenery = useMemo(() => makeScenery(town), [town]);
  const game = useRef<GameState>(newGame(town, mode));
  const [hud, setHud] = useState<Hud>({
    mission: 0,
    carrying: false,
    asking: false,
    stars: 0,
    moved: false,
    outcomes: {},
    left: mode === 'room' ? roundClockSeconds(town.missions.length) : 0,
    shot: 0,
    fines: 0,
    offRoad: false,
    patrol: 'away',
    paused: false,
  });
  const [toast, setToast] = useState<{ mission: Mission; outcome: Outcome } | null>(null);
  const [ask, setAskState] = useState<Ask | null>(null);
  const askRef = useRef<Ask | null>(null);
  const setAsk = useCallback((a: Ask | null) => {
    askRef.current = a;
    setAskState(a);
  }, []);
  const [soundOn, setSoundOn] = useState(sfx.on);
  const resumeRef = useRef<HTMLButtonElement>(null);

  // Music plays while driving, and stops when the round ends or the screen closes.
  useEffect(() => {
    sfx.music.start();
    return () => sfx.music.stop();
  }, []);

  const keys = useRef(new Set<string>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const particles = useRef<Particle[]>([]);
  /** Events from the room's answers, handled on the next frame. */
  const queued = useRef<GameEvent[]>([]);
  const log = useRef<Decision[]>([]);
  // Room mode: conduct, and whether the horn was pressed since the last frame.
  const police = useRef(createPolice());
  const honked = useRef(false);
  const finished = useRef(false);
  const seq = useRef(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const whoFor = useCallback(
    (actorId: string): Who => seat?.(actorId) ?? (bots ? 'bot' : 'here'),
    [seat, bots],
  );

  const doHonk = useCallback(() => {
    honked.current = true;
  }, []);

  const setPaused = useCallback((on: boolean) => {
    if (finished.current) return;
    game.current = pause(game.current, on);
    keys.current.clear();
    pointer.current = null;
    setHud((h) => (h.paused === on ? h : { ...h, paused: on }));
  }, []);

  const publish = useCallback(() => {
    if (!link) return;
    seq.current += 1;
    link.publish({
      code: link.code,
      optionId: town.optionId,
      seq: seq.current,
      state: game.current,
      log: log.current,
      infractions: police.current.infractions(),
      ask: liveAsk(askRef.current),
      finished: finished.current,
      bots,
    });
  }, [link, town, bots]);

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
      } else if (key === 'p' && !e.repeat) {
        setPaused(!game.current.paused);
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    const clear = () => keys.current.clear();
    // A room's clock must not run while nobody can see the screen.
    const hidden = () => {
      if (document.visibilityState === 'hidden' && mode === 'room') setPaused(true);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [doHonk, setPaused, mode]);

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
    let lastPublish = 0;
    let dust = 0;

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

    const result = (): DriveResult => {
      const { clock } = game.current;
      return {
        stars: game.current.starCount,
        state: game.current,
        log: log.current,
        infractions: police.current.infractions(),
        clock:
          clock.allowedS === null
            ? undefined
            : { allowedS: clock.allowedS, usedS: Math.min(clock.allowedS, clock.usedS) },
        bots,
      };
    };

    const end = (delay: number) => {
      finished.current = true;
      sfx.music.stop();
      sfx.done();
      publish();
      doneTimer = window.setTimeout(() => onDoneRef.current(result()), delay);
    };

    const handle = (events: GameEvent[], state: GameState) => {
      for (const e of events) {
        if (e.type === 'star') {
          sfx.star();
          float(e.x, e.y - 20, '+1');
        } else if (e.type === 'bump') {
          sfx.bump();
          float(e.x, e.y - 30, '💫', 0.8);
        } else if (e.type === 'honk') {
          sfx.honk();
          float(e.x, e.y - 60, '📯', 1);
          if (e.heard > 0) float(e.x + 40, e.y - 90, '🚗💨', 1.1);
        } else if (e.type === 'shotClock') {
          sfx.fine();
        } else if (e.type === 'pickup') {
          sfx.pickup();
          const b = building(town, e.mission.from);
          particles.current.push(...confetti(b.x, b.y, reduceMotion ? 0 : 16));
        } else if (e.type === 'ask') {
          sfx.pickup();
          // Scania decides its own investments without bargaining. Everyone else is offered a deal.
          const t0 = state.time;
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
          const t = state.truck;
          particles.current.push(...confetti(t.x, t.y, reduceMotion ? 0 : 140));
          end(2200);
        } else if (e.type === 'timeup') {
          float(state.truck.x, state.truck.y - 90, '⏰', 1.6);
          end(1400);
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const input = readInput();
      const honk = honked.current;
      honked.current = false;
      if (queued.current.length > 0) {
        const events = queued.current;
        queued.current = [];
        handle(events, game.current);
      }
      const paused = game.current.paused;
      const { state, events } = step(town, game.current, { ...input, honk }, dt);
      game.current = state;
      handle(events, state);

      // Room mode: the police watch the driving.
      let patrolPhase: PatrolPhase = 'away';
      if (mode === 'room' && !finished.current && !paused) {
        const tickResult = police.current.step({
          t: state.time,
          dt,
          onRoad: !state.offRoad,
          speed: Math.hypot(state.truck.vx, state.truck.vy),
          collided: events.some((e) => e.type === 'bump'),
          honked: honk,
        });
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
      }

      // Dust behind the truck on the grass, so the slowdown has a reason you can see.
      const speed = Math.hypot(state.truck.vx, state.truck.vy);
      dust -= dt;
      if (state.offRoad && speed > 60 && dust <= 0 && !reduceMotion) {
        dust = 0.18;
        const back = state.truck.angle + Math.PI;
        particles.current.push({
          x: state.truck.x + Math.cos(back) * 50,
          y: state.truck.y + Math.sin(back) * 50,
          vx: 0,
          vy: -30,
          life: 0.6,
          color: '',
          text: '💨',
        });
      }

      if (!paused) {
        particles.current = particles.current.filter((p) => {
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (!p.text) p.vy += 700 * dt;
          return p.life > 0;
        });
      }

      // The camera follows the truck, looking a little ahead.
      const k = Math.min(1, dt * 4);
      cam.x += (state.truck.x + state.truck.vx * 0.35 - cam.x) * k;
      cam.y += (state.truck.y + state.truck.vy * 0.35 - cam.y) * k;

      drawFrame(ctx, town, state, scenery, particles.current, cam, view);

      if (link && now - lastPublish > PUBLISH_EVERY_MS) {
        lastPublish = now;
        publish();
      }

      const fines = police.current.infractions().length;
      setHud((h) => {
        const moved = h.moved || Math.hypot(input.dx, input.dy) > 0.1;
        const left = Math.ceil(timeLeft(state) ?? 0);
        const shot = state.asking ? Math.ceil(shotLeft(state)) : 0;
        if (
          h.left === left &&
          h.shot === shot &&
          h.fines === fines &&
          h.offRoad === state.offRoad &&
          h.patrol === patrolPhase &&
          h.paused === state.paused &&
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
          shot,
          fines,
          offRoad: state.offRoad,
          patrol: patrolPhase,
          paused: state.paused,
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
  }, [town, scenery, reduceMotion, mode, bots, link, publish, setAsk]);

  /** Applies the room's answer once the reason (and any fading) is in. */
  const commit = useCallback(
    (mission: Mission, outcome: Outcome, why: string, letFade: boolean, deal: Deal = {}) => {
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
    },
    [town, setAsk],
  );

  // A company answering on its own device.
  useEffect(() => {
    if (!link) return;
    return link.onAnswer((a: RemoteAnswer) => {
      const current = askRef.current;
      if (current?.phase !== 'remote' || current.mission.id !== a.rel) return;
      const { mission, t0, share } = current;
      const deal: Deal = { share, seconds: Math.round((game.current.time - t0) * 10) / 10 };
      if (a.kind === 'yes') commit(mission, 'showed-up', a.why, a.fade, deal);
      else if (a.kind === 'no') commit(mission, 'no-show', a.why, false, deal);
      else if (a.counter !== undefined) {
        sfx.counter();
        setAsk({
          phase: 'counter',
          mission,
          t0,
          offered: share,
          counter: a.counter,
          who: 'remote',
          why: a.why,
        });
      }
    });
  }, [link, commit, setAsk]);

  // Music is quieter while a company decides, and faster in the last 30 seconds.
  const asking = ask !== null;
  useEffect(() => sfx.music.duck(asking || hud.paused), [asking, hud.paused]);
  const hurrying = mode === 'room' && hud.left <= 30 && hud.left > 0;
  useEffect(() => {
    sfx.music.hurry(hurrying);
    if (hurrying) sfx.lastCall();
  }, [hurrying]);
  useEffect(() => {
    if (hud.paused) resumeRef.current?.focus();
  }, [hud.paused]);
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
          if (game.current.paused) return;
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
          <button
            type="button"
            className={styles.round}
            aria-label={hud.paused ? 'Resume' : 'Pause'}
            aria-pressed={hud.paused}
            title="Pause (P)"
            onClick={() => setPaused(!game.current.paused)}
          >
            {hud.paused ? '▶' : '⏸'}
          </button>
          {room && link && (
            <a
              className={styles.round}
              href={`/play/#present=${link.code}`}
              target="_blank"
              rel="noreferrer"
              aria-label="Open the big screen for the room"
              title="Open the big screen for the room"
            >
              📺
            </a>
          )}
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
            <span>{room && hud.left <= 0 ? '⏰ Time is up!' : '🎉 All done!'}</span>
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
              title="Round clock. It waits up to 20 seconds while a company decides."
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
      {hud.patrol !== 'chasing' && hud.offRoad && !ask && hud.moved && (
        <div className={styles.grassHint} aria-live="polite">
          🌱 Grass is slow. Back on the road!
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
          who={whoFor(ask.mission.decider)}
          history={() => log.current.map(toRecord)}
          now={() => game.current.time}
          shotLeft={room ? hud.shot : undefined}
        />
      )}

      {hud.paused && (
        <div className={styles.pauseBackdrop}>
          <section className={styles.ask} role="dialog" aria-modal="true" aria-labelledby="paused">
            <span className={styles.askEmoji} aria-hidden="true">
              ⏸
            </span>
            <h2 id="paused" className={styles.askTitle}>
              Paused
            </h2>
            {room && (
              <p className={styles.askHint}>
                The clock has stopped. 💡 Illuminator, this is your moment.
              </p>
            )}
            <div className={styles.askButtons}>
              <button
                ref={resumeRef}
                type="button"
                className={styles.yes}
                onClick={() => setPaused(false)}
              >
                ▶ Go on <kbd>P</kbd>
              </button>
            </div>
          </section>
        </div>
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
