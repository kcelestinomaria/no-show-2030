import { roundClockSeconds } from './rules';
import { type Building, type Mission, type Town } from './town';
import { honkAt, seedTraffic, spawnCar, stepTraffic, type Car, type TrafficState } from './traffic';
import { TUNING } from './tuning';
import { at, onRoad, REACH, TRUCK_RADIUS } from './world';
import { BUILDING_RADIUS } from './town';

// The game rules, as pure functions: `step` takes the state and the player's input and
// returns the next state plus what happened, so the rules can be tested without a screen.
//
// Two modes. In "play" every delivery just works. In "room" (the provotype, "Who shows
// up?") the truck stops at each drop-off and the company there decides, out loud,
// whether it shows up. A no-show leaves a broken road. A changed relationship can let
// today's relationship fade. Room mode also has a round clock.

export { REACH, TRUCK_RADIUS };
export type { Car };

export type Mode = 'play' | 'room';
export type Outcome = 'showed-up' | 'no-show';

export interface Truck {
  x: number;
  y: number;
  /** Radians. 0 points right. */
  angle: number;
  vx: number;
  vy: number;
}

/**
 * The round clock. It runs while the truck drives. While a company decides it stops, but only
 * for the shot clock: a negotiation that runs long costs the room time again.
 */
export interface Clock {
  /** Null: no clock (the simple game). */
  allowedS: number | null;
  usedS: number;
  /** Seconds the current negotiation has taken. */
  askS: number;
  lastCall: boolean;
  timeUp: boolean;
}

export interface GameState {
  mode: Mode;
  truck: Truck;
  /** Cars and the seed that moves them. */
  traffic: TrafficState;
  /** Index into `town.stars` of the ones still there. */
  starsLeft: boolean[];
  starCount: number;
  mission: number;
  carrying: boolean;
  /** Road ids built so far, on top of today's roads. */
  built: string[];
  /** Room mode: the truck has arrived and waits for the company's answer. */
  asking: boolean;
  /** Room mode: the answer for each mission id. */
  outcomes: Record<string, Outcome>;
  /** Room mode: ids of today's relationships that the room let fade. */
  faded: string[];
  done: boolean;
  /** Seconds of play. Stands still while paused. */
  time: number;
  clock: Clock;
  paused: boolean;
  /** The truck is on the grass. */
  offRoad: boolean;
}

/** The direction the player wants to go. Length 0 (stop) to 1 (full speed). */
export interface Input {
  dx: number;
  dy: number;
  /** The horn was pressed this frame. */
  honk?: boolean;
}

export type GameEvent =
  | { type: 'star'; x: number; y: number }
  | { type: 'pickup'; mission: Mission }
  | { type: 'deliver'; mission: Mission }
  | { type: 'ask'; mission: Mission }
  | { type: 'refuse'; mission: Mission }
  | { type: 'bump'; x: number; y: number }
  | { type: 'honk'; x: number; y: number; heard: number }
  | { type: 'lastCall' }
  /** The shot clock ran out: the round clock is running again. */
  | { type: 'shotClock' }
  | { type: 'timeup' }
  | { type: 'done' };

export const MAX_SPEED = 430;
const ACCEL = 5;
const STAR_REACH = TRUCK_RADIUS + 26;

export function building(town: Town, id: string): Building {
  return at(town, id);
}

/** Where the player should drive next, or null when every delivery is done. */
export function target(town: Town, s: GameState): Building | null {
  const m = town.missions[s.mission];
  if (!m || s.done) return null;
  return building(town, s.carrying ? m.to : m.from);
}

export function newGame(town: Town, mode: Mode = 'play', seed = 7): GameState {
  const start = town.buildings.find((b) => b.id === 'scania') ?? town.buildings[0];
  return {
    mode,
    truck: { x: start.x, y: start.y + REACH + 10, angle: -Math.PI / 2, vx: 0, vy: 0 },
    traffic: seedTraffic(town, [], [], seed),
    starsLeft: town.stars.map(() => true),
    starCount: 0,
    mission: 0,
    carrying: false,
    built: [],
    asking: false,
    outcomes: {},
    faded: [],
    done: town.missions.length === 0,
    time: 0,
    clock: {
      allowedS: mode === 'room' ? roundClockSeconds(town.missions.length) : null,
      usedS: 0,
      askS: 0,
      lastCall: false,
      timeUp: false,
    },
    paused: false,
    offRoad: false,
  };
}

/** Seconds left on the round clock, or null when there is none. */
export function timeLeft(s: GameState): number | null {
  return s.clock.allowedS === null ? null : Math.max(0, s.clock.allowedS - s.clock.usedS);
}

/** Seconds left on the shot clock of the current negotiation. */
export function shotLeft(s: GameState): number {
  return TUNING.clock.shotClockS - s.clock.askS;
}

/** Pauses or resumes. While paused nothing moves and no clock runs. */
export function pause(prev: GameState, paused: boolean): GameState {
  return prev.paused === paused ? prev : { ...prev, paused };
}

function tickClock(s: GameState, dt: number, events: GameEvent[]): void {
  const c = s.clock;
  const allowedS = c.allowedS;
  if (allowedS === null || s.done) return;
  const clock = { ...c, allowedS };
  if (s.asking) {
    const before = clock.askS;
    clock.askS += dt;
    const shot = TUNING.clock.shotClockS;
    if (before < shot && clock.askS >= shot) events.push({ type: 'shotClock' });
    if (clock.askS > shot) clock.usedS += Math.min(dt, clock.askS - shot);
  } else {
    clock.usedS += dt;
  }
  if (!clock.lastCall && clock.allowedS - clock.usedS <= TUNING.clock.lastCallS) {
    clock.lastCall = true;
    events.push({ type: 'lastCall' });
  }
  // Time is up: the round ends with the deliveries made so far. A company that is deciding
  // still gets to finish its answer.
  if (clock.usedS >= clock.allowedS && !s.asking) {
    clock.usedS = clock.allowedS;
    clock.timeUp = true;
    s.done = true;
    s.carrying = false;
    events.push({ type: 'timeup' });
  }
  s.clock = clock;
}

/** Advances the game by `dt` seconds. Returns a new state and the events that happened. */
export function step(
  town: Town,
  prev: GameState,
  input: Input,
  dt: number,
): { state: GameState; events: GameEvent[] } {
  if (prev.paused) return { state: prev, events: [] };
  const events: GameEvent[] = [];
  const s: GameState = {
    ...prev,
    truck: { ...prev.truck },
    starsLeft: [...prev.starsLeft],
    built: [...prev.built],
    time: prev.time + dt,
  };
  const t = s.truck;
  // While a company decides, and after the round, the truck waits.
  if (s.asking || s.clock.timeUp) input = { dx: 0, dy: 0, honk: input.honk };

  // Drive: steer straight toward where the player points. Easy for small hands.
  // The grass is slow going.
  const top = MAX_SPEED * (prev.offRoad ? TUNING.truck.grassSpeed : 1);
  const len = Math.hypot(input.dx, input.dy);
  const norm = Math.max(1, len);
  const want = len > 0.05 ? { x: input.dx / norm, y: input.dy / norm } : { x: 0, y: 0 };
  const k = Math.min(1, ACCEL * dt);
  t.vx += (want.x * top - t.vx) * k;
  t.vy += (want.y * top - t.vy) * k;
  t.x += t.vx * dt;
  t.y += t.vy * dt;
  const speed = Math.hypot(t.vx, t.vy);
  if (speed > 20) {
    const goal = Math.atan2(t.vy, t.vx);
    let d = goal - t.angle;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    t.angle += d * Math.min(1, 10 * dt);
  }

  // Buildings are solid: slide around them.
  for (const b of town.buildings) {
    const dx = t.x - b.x;
    const dy = t.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    const min = BUILDING_RADIUS + TRUCK_RADIUS;
    if (dist < min) {
      t.x = b.x + (dx / dist) * min;
      t.y = b.y + (dy / dist) * min;
    }
  }
  t.x = Math.max(TRUCK_RADIUS, Math.min(town.width - TRUCK_RADIUS, t.x));
  t.y = Math.max(TRUCK_RADIUS, Math.min(town.height - TRUCK_RADIUS, t.y));
  s.offRoad = !onRoad(town, t.x, t.y);

  // The horn: cars ahead pull aside after a short courtesy delay.
  let traffic = prev.traffic;
  if (input.honk) {
    const honked = honkAt(traffic.cars, t);
    traffic = { ...traffic, cars: honked.cars };
    events.push({ type: 'honk', x: t.x, y: t.y, heard: honked.heard });
  }

  // Traffic. A bump sends a car spinning, nothing worse.
  const moved = stepTraffic(town, traffic, t, s.built, s.faded, s.time, dt);
  s.traffic = moved.traffic;
  for (const b of moved.bumps) events.push({ type: 'bump', x: b.x, y: b.y });

  // Stars.
  town.stars.forEach((star, i) => {
    if (s.starsLeft[i] && Math.hypot(star.x - t.x, star.y - t.y) < STAR_REACH) {
      s.starsLeft[i] = false;
      s.starCount += 1;
      events.push({ type: 'star', x: star.x, y: star.y });
    }
  });

  // Deliveries.
  const mission = town.missions[s.mission];
  if (mission && !s.done) {
    const goal = building(town, s.carrying ? mission.to : mission.from);
    if (Math.hypot(goal.x - t.x, goal.y - t.y) < REACH) {
      if (!s.carrying) {
        s.carrying = true;
        events.push({ type: 'pickup', mission });
      } else if (s.mode === 'room') {
        if (!s.asking) {
          s.asking = true;
          s.clock = { ...s.clock, askS: 0 };
          t.vx = 0;
          t.vy = 0;
          events.push({ type: 'ask', mission });
        }
      } else {
        finish(town, s, mission, 'showed-up', events);
      }
    }
  }

  tickClock(s, dt, events);
  return { state: s, events };
}

function finish(town: Town, s: GameState, mission: Mission, outcome: Outcome, events: GameEvent[]) {
  s.carrying = false;
  s.asking = false;
  s.clock = { ...s.clock, askS: 0 };
  s.mission += 1;
  if (s.mode === 'room') s.outcomes = { ...s.outcomes, [mission.id]: outcome };
  if (outcome === 'showed-up') {
    if (!s.built.includes(mission.roadId)) {
      s.built.push(mission.roadId);
      const road = town.roads.find((r) => r.id === mission.roadId);
      if (road && road.status !== 'existing') {
        // A new road gets its first car straight away, so the town visibly comes alive.
        const traffic = { ...s.traffic, cars: [...s.traffic.cars] };
        spawnCar(town, traffic, road.id, true);
        s.traffic = traffic;
      }
    }
    events.push({ type: 'deliver', mission });
  } else {
    events.push({ type: 'refuse', mission });
  }
  if (s.mission >= town.missions.length) {
    s.done = true;
    events.push({ type: 'done' });
  }
}

/** Room mode: the company at the drop-off answers. */
export function decide(
  town: Town,
  prev: GameState,
  outcome: Outcome,
): { state: GameState; events: GameEvent[] } {
  const mission = town.missions[prev.mission];
  if (!prev.asking || !mission) return { state: prev, events: [] };
  const s: GameState = { ...prev, built: [...prev.built] };
  const events: GameEvent[] = [];
  finish(town, s, mission, outcome, events);
  return { state: s, events };
}

/** Room mode: lets one of today's relationships fade (hospicing). */
export function fade(prev: GameState, baselineId: string): GameState {
  if (prev.faded.includes(baselineId)) return prev;
  return { ...prev, faded: [...prev.faded, baselineId] };
}
