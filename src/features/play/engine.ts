import { BUILDING_RADIUS, type Building, type Mission, type Town } from './town';

// The game rules, as pure functions: `step` takes the state and the player's input and
// returns the next state plus what happened, so the rules can be tested without a screen.

export interface Truck {
  x: number;
  y: number;
  /** Radians. 0 points right. */
  angle: number;
  vx: number;
  vy: number;
}

export interface Car {
  roadId: string;
  /** 0..1 along the road from `a` to `b`. */
  t: number;
  dir: 1 | -1;
  speed: number;
  color: string;
  /** Seconds left spinning after a bump. */
  spin: number;
  x: number;
  y: number;
  angle: number;
}

export interface GameState {
  truck: Truck;
  cars: Car[];
  /** Index into `town.stars` of the ones still there. */
  starsLeft: boolean[];
  starCount: number;
  mission: number;
  carrying: boolean;
  /** Road ids built so far, on top of today's roads. */
  built: string[];
  done: boolean;
  time: number;
}

/** The direction the player wants to go. Length 0 (stop) to 1 (full speed). */
export interface Input {
  dx: number;
  dy: number;
}

export type GameEvent =
  | { type: 'star'; x: number; y: number }
  | { type: 'pickup'; mission: Mission }
  | { type: 'deliver'; mission: Mission }
  | { type: 'bump'; x: number; y: number }
  | { type: 'done' };

export const MAX_SPEED = 430;
const ACCEL = 5;
export const TRUCK_RADIUS = 34;
const CAR_RADIUS = 22;
/** How close the truck must get to a building to pick up or drop off. */
export const REACH = BUILDING_RADIUS + TRUCK_RADIUS + 70;
const STAR_REACH = TRUCK_RADIUS + 26;
const CAR_COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#da77f2', '#ff922b'];

export function building(town: Town, id: string): Building {
  const b = town.buildings.find((x) => x.id === id);
  if (!b) throw new Error(`No building ${id}`);
  return b;
}

/** Where the player should drive next, or null when every delivery is done. */
export function target(town: Town, s: GameState): Building | null {
  const m = town.missions[s.mission];
  if (!m) return null;
  return building(town, s.carrying ? m.to : m.from);
}

function roadEnds(town: Town, roadId: string) {
  const road = town.roads.find((r) => r.id === roadId)!;
  return [building(town, road.a), building(town, road.b)] as const;
}

function placeCar(town: Town, car: Car): void {
  const [a, b] = roadEnds(town, car.roadId);
  car.x = a.x + (b.x - a.x) * car.t;
  car.y = a.y + (b.y - a.y) * car.t;
  if (car.spin <= 0) {
    car.angle = Math.atan2(b.y - a.y, b.x - a.x) + (car.dir < 0 ? Math.PI : 0);
  }
}

function newCar(town: Town, roadId: string, i: number): Car {
  const car: Car = {
    roadId,
    t: 0.25 + ((i * 0.37) % 0.5),
    dir: i % 2 === 0 ? 1 : -1,
    speed: 0.05 + (i % 3) * 0.015,
    color: CAR_COLORS[i % CAR_COLORS.length],
    spin: 0,
    x: 0,
    y: 0,
    angle: 0,
  };
  placeCar(town, car);
  return car;
}

export function newGame(town: Town): GameState {
  const start = town.buildings.find((b) => b.id === 'scania') ?? town.buildings[0];
  const cars = town.roads
    .filter((r) => r.status === 'existing')
    .map((r, i) => newCar(town, r.id, i));
  return {
    truck: { x: start.x, y: start.y + REACH + 10, angle: -Math.PI / 2, vx: 0, vy: 0 },
    cars,
    starsLeft: town.stars.map(() => true),
    starCount: 0,
    mission: 0,
    carrying: false,
    built: [],
    done: town.missions.length === 0,
    time: 0,
  };
}

/** Advances the game by `dt` seconds. Returns a new state and the events that happened. */
export function step(
  town: Town,
  prev: GameState,
  input: Input,
  dt: number,
): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  const s: GameState = {
    ...prev,
    truck: { ...prev.truck },
    cars: prev.cars.map((c) => ({ ...c })),
    starsLeft: [...prev.starsLeft],
    built: [...prev.built],
    time: prev.time + dt,
  };
  const t = s.truck;

  // Drive: steer straight toward where the player points. Easy for small hands.
  const len = Math.hypot(input.dx, input.dy);
  const norm = Math.max(1, len);
  const want = len > 0.05 ? { x: input.dx / norm, y: input.dy / norm } : { x: 0, y: 0 };
  const k = Math.min(1, ACCEL * dt);
  t.vx += (want.x * MAX_SPEED - t.vx) * k;
  t.vy += (want.y * MAX_SPEED - t.vy) * k;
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

  // Traffic drives up and down the roads. A bump sends a car spinning, nothing worse.
  for (const car of s.cars) {
    if (car.spin > 0) {
      car.spin -= dt;
      car.angle += dt * 14;
    } else {
      car.t += car.dir * car.speed * dt;
      if (car.t > 0.85) {
        car.t = 0.85;
        car.dir = -1;
      } else if (car.t < 0.15) {
        car.t = 0.15;
        car.dir = 1;
      }
    }
    placeCar(town, car);
    if (car.spin <= 0 && Math.hypot(car.x - t.x, car.y - t.y) < CAR_RADIUS + TRUCK_RADIUS) {
      car.spin = 0.8;
      car.dir = car.dir === 1 ? -1 : 1;
      events.push({ type: 'bump', x: car.x, y: car.y });
    }
  }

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
      } else {
        s.carrying = false;
        s.mission += 1;
        if (!s.built.includes(mission.roadId)) {
          s.built.push(mission.roadId);
          const road = town.roads.find((r) => r.id === mission.roadId);
          if (road && road.status !== 'existing') s.cars.push(newCar(town, road.id, s.cars.length));
        }
        events.push({ type: 'deliver', mission });
        if (s.mission >= town.missions.length) {
          s.done = true;
          events.push({ type: 'done' });
        }
      }
    }
  }

  return { state: s, events };
}
