import { useEffect, useMemo, useRef, useState } from 'react';
import { REDUCED_MOTION, useMediaQuery } from '../../lib/useMediaQuery';
import { confetti, drawFrame, makeScenery, type Camera, type Particle } from './draw';
import { building, newGame, step, type GameState, type Input } from './engine';
import { sfx } from './sfx';
import type { Mission, Town } from './town';
import styles from './Play.module.css';

interface DriveProps {
  town: Town;
  onHome: () => void;
  onDone: (stars: number) => void;
}

interface Hud {
  mission: number;
  carrying: boolean;
  stars: number;
  moved: boolean;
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

function honk(game: GameState, particles: Particle[]) {
  sfx.honk();
  const t = game.truck;
  particles.push({ x: t.x, y: t.y - 60, vx: 0, vy: -90, life: 1, color: '', text: '📯' });
}

export function Drive({ town, onHome, onDone }: DriveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reduceMotion = useMediaQuery(REDUCED_MOTION);
  const scenery = useMemo(() => makeScenery(town), [town]);
  const [hud, setHud] = useState<Hud>({ mission: 0, carrying: false, stars: 0, moved: false });
  const [toast, setToast] = useState<Mission | null>(null);
  const [soundOn, setSoundOn] = useState(sfx.on);

  const game = useRef<GameState>(newGame(town));
  const keys = useRef(new Set<string>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const particles = useRef<Particle[]>([]);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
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

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const input = readInput();
      const { state, events } = step(town, game.current, input, dt);
      game.current = state;

      for (const e of events) {
        if (e.type === 'star') {
          sfx.star();
          particles.current.push({
            x: e.x,
            y: e.y - 20,
            vx: 0,
            vy: -120,
            life: 0.9,
            color: '',
            text: '+1',
          });
        } else if (e.type === 'bump') {
          sfx.bump();
          particles.current.push({
            x: e.x,
            y: e.y - 30,
            vx: 0,
            vy: -100,
            life: 0.8,
            color: '',
            text: '💫',
          });
        } else if (e.type === 'pickup') {
          sfx.pickup();
          const b = building(town, e.mission.from);
          particles.current.push(...confetti(b.x, b.y, reduceMotion ? 0 : 16));
        } else if (e.type === 'deliver') {
          sfx.deliver();
          const b = building(town, e.mission.to);
          particles.current.push(...confetti(b.x, b.y, reduceMotion ? 0 : 60));
          setToast(e.mission);
          window.clearTimeout(toastTimer);
          toastTimer = window.setTimeout(() => setToast(null), 5000);
        } else if (e.type === 'done') {
          sfx.done();
          const t = state.truck;
          particles.current.push(...confetti(t.x, t.y, reduceMotion ? 0 : 140));
          doneTimer = window.setTimeout(() => onDoneRef.current(game.current.starCount), 2200);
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
        if (
          h.mission === state.mission &&
          h.carrying === state.carrying &&
          h.stars === state.starCount &&
          h.moved === moved
        ) {
          return h;
        }
        return { mission: state.mission, carrying: state.carrying, stars: state.starCount, moved };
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

  const mission = town.missions[hud.mission];
  const goal = mission ? building(town, hud.carrying ? mission.to : mission.from) : null;
  const total = town.missions.length;

  const setPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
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
                {hud.carrying ? 'Bring it to ' : 'Get the box at '}
                <strong>
                  {goal.emoji} {goal.name}
                </strong>
              </span>
            </>
          ) : (
            <span>🎉 All done!</span>
          )}
          <span className={styles.dots} aria-label={`${hud.mission} of ${total} boxes delivered`}>
            {town.missions.map((m, i) => (
              <span key={m.id} className={i < hud.mission ? styles.dotOn : styles.dot} />
            ))}
          </span>
        </div>

        <div className={styles.starCount} aria-label={`${hud.stars} stars`}>
          ⭐ {hud.stars}
        </div>
      </div>

      {toast && (
        <div className={styles.toast} role="status">
          <div className={styles.toastRoute}>
            <span>
              {building(town, toast.from).emoji} {building(town, toast.from).name}
            </span>
            <span aria-hidden="true">➜</span>
            <span>
              {building(town, toast.to).emoji} {building(town, toast.to).name}
            </span>
          </div>
          <div className={styles.toastLabel}>“{toast.label}”</div>
          <span className={toast.status === 'new' ? styles.chipNew : styles.chipChanged}>
            {toast.status === 'new' ? '＋ New connection!' : '↻ Connection changed!'}
          </span>
        </div>
      )}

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
