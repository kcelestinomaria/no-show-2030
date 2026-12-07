import { useEffect, useMemo, useRef } from 'react';
import { drawFrame, makeScenery, type Camera } from './draw';
import type { DriveResult } from './Drive';
import { newGame, type GameState } from './engine';
import type { Snapshot } from './live';
import type { Town } from './town';
import styles from './Rooms.module.css';

// The town as another screen sees it, drawn from the driver's latest snapshot. "whole" fits
// the whole town (the big screen); "follow" stays with the truck (a company's phone).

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
  view: mode,
  label,
}: {
  town: Town;
  state: GameState | null;
  view: 'whole' | 'follow';
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Before the first snapshot, show the town as it is today.
  const today = useMemo(() => newGame(town, 'room'), [town]);
  const latest = useRef(state ?? today);
  useEffect(() => {
    latest.current = state ?? today;
  }, [state, today]);
  const scenery = useMemo(() => makeScenery(town), [town]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || typeof window.requestAnimationFrame !== 'function') return;
    let frame = 0;
    let view = { w: 0, h: 0 };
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
    const tick = () => {
      const s = latest.current;
      if (s && view.w > 0) {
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
