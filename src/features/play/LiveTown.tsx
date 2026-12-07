import { useEffect, useMemo, useRef } from 'react';
import type { TruckPosition } from '../../lib/live';
import { drawFrame, makeScenery, type Camera } from './draw';
import type { DriveResult } from './Drive';
import { newGame, type GameState } from './engine';
import type { Snapshot } from './live';
import type { Town } from './town';
import { stepTraffic } from './traffic';
import styles from './Rooms.module.css';

// The town as another screen sees it. Snapshots arrive only when something changes, so this
// screen moves the traffic itself in between, and glides the truck toward its latest position
// (truck messages arrive 4 times a second). "whole" fits the town (the big screen); "follow"
// stays with the truck (a company's screen).

export function resultOf(snap: Snapshot): DriveResult {
  const { clock } = snap.state;
  return {
    stars: snap.state.starCount,
    state: snap.state,
    log: snap.log,
    infractions: snap.infractions,
    clock:
      clock.allowedS === null
        ? undefined
        : { allowedS: clock.allowedS, usedS: Math.min(clock.allowedS, clock.usedS) },
    bots: snap.bots,
  };
}

export function LiveTown({
  town,
  state,
  truck = null,
  view: mode,
  label,
}: {
  town: Town;
  state: GameState | null;
  truck?: TruckPosition | null;
  view: 'whole' | 'follow';
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scenery = useMemo(() => makeScenery(town), [town]);
  // Before the first snapshot, show the town as it is today.
  const today = useMemo(() => newGame(town, 'room'), [town]);
  const shown = useRef<GameState>(state ?? today);
  const target = useRef<TruckPosition | null>(truck);
  useEffect(() => {
    const next = state ?? today;
    const drawn = shown.current.truck;
    // While truck messages arrive, keep the truck where it is drawn: it glides on from there.
    shown.current = {
      ...next,
      truck: target.current ? { ...next.truck, x: drawn.x, y: drawn.y } : next.truck,
    };
  }, [state, today]);
  useEffect(() => {
    target.current = truck;
  }, [truck]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || typeof window.requestAnimationFrame !== 'function') return;
    let frame = 0;
    let view = { w: 0, h: 0 };
    let last = performance.now();
    const cam: Camera = { x: town.width / 2, y: town.height / 2, zoom: 0.5 };
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      view = { w: canvas.clientWidth, h: canvas.clientHeight };
      canvas.width = Math.round(view.w * dpr);
      canvas.height = Math.round(view.h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener('resize', size);
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let s = shown.current;
      const goal = target.current;
      const k = Math.min(1, dt * 8);
      const truck = goal
        ? {
            ...s.truck,
            x: s.truck.x + (goal.x - s.truck.x) * k,
            y: s.truck.y + (goal.y - s.truck.y) * k,
            angle: goal.heading,
          }
        : s.truck;
      // Traffic keeps moving between snapshots, unless the game is paused or over.
      const still = s.paused || s.done;
      const time = still ? s.time : s.time + dt;
      const traffic = still
        ? s.traffic
        : stepTraffic(town, s.traffic, truck, s.built, s.faded, time, dt).traffic;
      s = { ...s, truck, traffic, time };
      shown.current = s;
      if (view.w > 0) {
        if (mode === 'whole') {
          cam.zoom = Math.min(view.w / town.width, view.h / town.height);
          cam.x = town.width / 2;
          cam.y = town.height / 2;
        } else {
          cam.zoom = Math.max(0.3, Math.min(0.7, view.w / 1400));
          cam.x += (s.truck.x - cam.x) * 0.15;
          cam.y += (s.truck.y - cam.y) * 0.15;
        }
        drawFrame(ctx, town, s, scenery, [], cam, view, { minimap: false });
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', size);
    };
  }, [town, scenery, mode]);

  return (
    <canvas
      ref={ref}
      className={mode === 'whole' ? styles.liveWhole : styles.liveFollow}
      style={mode === 'whole' ? { aspectRatio: `${town.width} / ${town.height}` } : undefined}
      role="img"
      aria-label={label}
    />
  );
}
