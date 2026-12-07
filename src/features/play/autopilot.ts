import { building, decide, MAX_SPEED, newGame, step, target, type GameState } from './engine';
import { TUNING } from './tuning';
import type { Town } from './town';
import { REACH } from './world';

// N24: a scripted driver for the round clock. It plays the real engine (same physics, same
// traffic, same clock) with a few human habits dialled in: how hard it pushes the stick, how
// long it looks for the next place, how long a company talks. Not a playtest: it says whether
// the clock is in the right range before people play, so a playtest is not wasted on a clock
// that is plainly too tight or too loose.

export interface Driver {
  name: string;
  /** Share of top speed the driver holds: nobody keeps the stick fully pressed. */
  speed: number;
  /** Seconds standing still at each pickup and drop-off, finding where to go next. */
  lookS: number;
  /** Seconds a company takes to answer. The round clock stops for the shot clock only. */
  talkS: number;
  /** Cuts across the grass instead of following the roads. */
  straight?: boolean;
}

/** From a driver who knows the town to a room that has never played. */
export const DRIVERS: Driver[] = [
  { name: 'knows the town', speed: 1, lookS: 0.3, talkS: 6 },
  { name: 'first-time room', speed: 0.8, lookS: 2.5, talkS: 22 },
  { name: 'slow, chatty room', speed: 0.65, lookS: 4, talkS: 35 },
  { name: 'cuts across the grass', speed: 0.8, lookS: 2.5, talkS: 22, straight: true },
];

export interface SimResult {
  stopsMade: number;
  stopsTotal: number;
  /** 0 to 1. */
  share: number;
  /** Seconds left on the round clock. */
  timeLeftS: number;
  allowedS: number;
  /** Round-clock seconds each stop took (drive, look, talk), in order. */
  perStop: number[];
}

const STEP = 1 / 30;

/** The shortest way between two buildings along the roads (any road counts as road). */
function route(town: Town, from: string, to: string): string[] {
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const open = new Set(town.buildings.map((b) => b.id));
  while (open.size) {
    let here: string | null = null;
    for (const id of open)
      if (dist.has(id) && (here === null || dist.get(id)! < dist.get(here)!)) here = id;
    if (here === null || here === to) break;
    open.delete(here);
    const a = building(town, here);
    for (const r of town.roads) {
      const next = r.a === here ? r.b : r.b === here ? r.a : null;
      if (!next || !open.has(next)) continue;
      const b = building(town, next);
      const d = dist.get(here)! + Math.hypot(a.x - b.x, a.y - b.y);
      if (d < (dist.get(next) ?? Infinity)) {
        dist.set(next, d);
        prev.set(next, here);
      }
    }
  }
  if (!dist.has(to)) return [to];
  const path = [to];
  while (path[0] !== from) path.unshift(prev.get(path[0])!);
  return path.slice(1);
}

/** The building the truck stands at, or the nearest one. */
function nearest(town: Town, s: GameState): string {
  let best = town.buildings[0];
  for (const b of town.buildings)
    if (
      Math.hypot(b.x - s.truck.x, b.y - s.truck.y) <
      Math.hypot(best.x - s.truck.x, best.y - s.truck.y)
    )
      best = b;
  return best.id;
}

/** Plays one round with this driver. Every company shows up. */
export function simulate(town: Town, driver: Driver, seed = 7): SimResult {
  let s = newGame(town, 'room', seed);
  const allowedS = s.clock.allowedS ?? 0;
  const perStop: number[] = [];
  let legStart = 0;
  let waypoints: string[] = [];
  let goalKey = '';
  let wait = driver.lookS;
  let talk = 0;
  // Safety net: a round never runs past three clocks plus all the talking.
  const limit = allowedS * 3 + town.missions.length * driver.talkS;

  while (!s.done && s.time < limit) {
    if (s.asking) {
      talk += STEP;
      s = step(town, s, { dx: 0, dy: 0 }, STEP).state;
      if (talk >= driver.talkS) {
        s = decide(town, s, 'showed-up').state;
        talk = 0;
        wait = driver.lookS;
        perStop.push(s.clock.usedS - legStart);
        legStart = s.clock.usedS;
      }
      continue;
    }
    const goal = target(town, s);
    if (!goal) break;
    const key = `${s.mission}:${s.carrying}`;
    if (key !== goalKey) {
      if (goalKey && s.carrying) wait = driver.lookS; // just picked up: look for the drop-off
      goalKey = key;
      waypoints = driver.straight ? [goal.id] : route(town, nearest(town, s), goal.id);
    }
    let input = { dx: 0, dy: 0 };
    if (wait > 0) {
      wait -= STEP;
    } else {
      // Head for the next building on the way; move on once inside its yard.
      while (waypoints.length > 1) {
        const w = building(town, waypoints[0]);
        if (Math.hypot(w.x - s.truck.x, w.y - s.truck.y) < REACH) waypoints.shift();
        else break;
      }
      const w = building(town, waypoints[0] ?? goal.id);
      const dx = w.x - s.truck.x;
      const dy = w.y - s.truck.y;
      const len = Math.hypot(dx, dy) || 1;
      input = { dx: (dx / len) * driver.speed, dy: (dy / len) * driver.speed };
    }
    s = step(town, s, input, STEP).state;
  }

  const stopsTotal = town.missions.length;
  return {
    stopsMade: s.mission,
    stopsTotal,
    share: stopsTotal ? s.mission / stopsTotal : 1,
    timeLeftS: Math.max(0, allowedS - s.clock.usedS),
    allowedS,
    perStop,
  };
}

/** What the clock gives per delivery, and the best time a straight drive at top speed needs. */
export const CLOCK_FACTS = {
  perDeliveryS: TUNING.clock.perDelivery,
  shotClockS: TUNING.clock.shotClockS,
  topSpeed: MAX_SPEED,
};
