import type { Road, Town } from './town';
import { TUNING } from './tuning';
import { laneOf, TRUCK_RADIUS, type Lane } from './world';

// N18 and N19: traffic that keeps right, follows the car in front, thickens and thins like a
// rush hour, waits its turn at a junction, and pulls aside when the truck honks. Pure: it takes
// the cars and returns the next cars, with a seeded random number so a replay is the same.

export interface Car {
  id: number;
  roadId: string;
  /** The car drives from this building to that one, in the right-hand lane. */
  from: string;
  to: string;
  /** Distance along the road from `from`. */
  s: number;
  /** Speed now, and the speed it would like. */
  v: number;
  v0: number;
  color: string;
  /** Seconds left spinning after a bump. */
  spin: number;
  /** Seconds until it reacts to a honk. */
  yieldIn: number;
  /** Seconds left pulled aside. */
  asideFor: number;
  /** 0 in its lane, 1 on the shoulder. Eases between the two. */
  aside: number;
  /** Seconds it has waited at a junction. */
  wait: number;
  x: number;
  y: number;
  angle: number;
  /** 0 to 1: cars fade in and out where they enter and leave a building's yard. */
  alpha: number;
}

export interface TrafficState {
  cars: Car[];
  /** Seed for the next random number. */
  seed: number;
  spawnIn: number;
  nextId: number;
}

export interface TruckLike {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

const CAR_RADIUS = 22;
const CAR_COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#da77f2', '#ff922b'];

/** A small linear congruential generator. Returns the number and the next seed. */
export function nextRandom(seed: number): [number, number] {
  const next = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return [next / 4294967296, next];
}

/** A road carries traffic when it is built, or when one of today's relationships on it is alive. */
export function drivable(road: Road, built: readonly string[], faded: readonly string[]): boolean {
  return built.includes(road.id) || road.baselineIds.some((id) => !faded.includes(id));
}

/** How busy the town is now: `quiet` at the start, 1 at the peak, then quiet again. */
export function rush(time: number): number {
  const { quiet, rushPeriodS } = TUNING.traffic;
  const wave = 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / rushPeriodS);
  return quiet + (1 - quiet) * wave;
}

/** How many cars the town wants now. */
export function targetCars(roadCount: number, time: number): number {
  if (roadCount === 0) return 0;
  return Math.max(1, Math.round(roadCount * TUNING.traffic.perRoad * rush(time)));
}

function place(car: Car, lane: Lane): void {
  const { lane: offset, shoulder } = TUNING.road;
  const side = offset + car.aside * shoulder;
  car.x = lane.ax + lane.ux * car.s + lane.nx * side;
  car.y = lane.ay + lane.uy * car.s + lane.ny * side;
  if (car.spin <= 0) car.angle = Math.atan2(lane.uy, lane.ux);
  const fade = 40;
  car.alpha = Math.max(0, Math.min(1, 0.3 + Math.min(car.s - lane.start, lane.end - car.s) / fade));
}

/** The Intelligent Driver Model: speed up toward v0, brake for whatever is ahead. */
export function idm(v: number, v0: number, gap: number | null, dv: number): number {
  const { accel, brake, minGap, headwayS } = TUNING.traffic;
  const free = 1 - Math.pow(v / Math.max(1, v0), 4);
  if (gap === null) return accel * free;
  const want = minGap + Math.max(0, v * headwayS + (v * dv) / (2 * Math.sqrt(accel * brake)));
  const acc = accel * (free - Math.pow(want / Math.max(1, gap), 2));
  return Math.max(-3 * brake, acc);
}

/** Adds one car at the start of a road, if its entrance is clear. */
export function spawnCar(town: Town, t: TrafficState, roadId: string, fromA: boolean): Car | null {
  const road = town.roads.find((r) => r.id === roadId);
  if (!road) return null;
  const from = fromA ? road.a : road.b;
  const to = fromA ? road.b : road.a;
  const lane = laneOf(town, from, to);
  if (entranceBusy(t.cars, roadId, from, lane)) return null;
  const [r1, s1] = nextRandom(t.seed);
  const [r2, s2] = nextRandom(s1);
  t.seed = s2;
  const { speedMin, speedMax } = TUNING.traffic;
  const v0 = speedMin + r1 * (speedMax - speedMin);
  const car: Car = {
    id: t.nextId++,
    roadId,
    from,
    to,
    s: lane.start,
    v: v0 * 0.6,
    v0,
    color: CAR_COLORS[Math.floor(r2 * CAR_COLORS.length)],
    spin: 0,
    yieldIn: 0,
    asideFor: 0,
    aside: 0,
    wait: 0,
    x: 0,
    y: 0,
    angle: 0,
    alpha: 0,
  };
  place(car, lane);
  t.cars.push(car);
  return car;
}

function entranceBusy(cars: readonly Car[], roadId: string, from: string, lane: Lane): boolean {
  const room = TUNING.traffic.carLength * 1.6;
  return cars.some((c) => c.roadId === roadId && c.from === from && c.s < lane.start + room);
}

/** Fills a town with its first cars, spread along today's roads. */
export function seedTraffic(
  town: Town,
  built: readonly string[],
  faded: readonly string[],
  seed = 1,
): TrafficState {
  const t: TrafficState = { cars: [], seed, spawnIn: 0, nextId: 1 };
  const roads = town.roads.filter((r) => drivable(r, built, faded));
  const want = targetCars(roads.length, 0);
  for (let i = 0; i < want; i++) {
    const road = roads[i % roads.length];
    const car = spawnCar(town, t, road.id, i % 2 === 0);
    if (!car) continue;
    const lane = laneOf(town, car.from, car.to);
    // Spread them along the road instead of all at the start.
    const [r, next] = nextRandom(t.seed);
    t.seed = next;
    car.s = lane.start + r * (lane.end - lane.start);
    car.v = car.v0;
    place(car, lane);
  }
  return t;
}

export interface TrafficStep {
  traffic: TrafficState;
  /** Cars the truck bumped this frame. */
  bumps: { x: number; y: number }[];
}

/**
 * Moves every car by `dt`. Cars follow the car (or the truck) in front of them, change road at
 * a building, wait if the next road's entrance is taken, and leave when the town is too busy.
 */
export function stepTraffic(
  town: Town,
  prev: TrafficState,
  truck: TruckLike,
  built: readonly string[],
  faded: readonly string[],
  time: number,
  dt: number,
): TrafficStep {
  const t: TrafficState = { ...prev, cars: prev.cars.map((c) => ({ ...c })) };
  const bumps: TrafficStep['bumps'] = [];
  const roads = town.roads.filter((r) => drivable(r, built, faded));
  const want = targetCars(roads.length, time);
  const lanes = new Map<string, Lane>();
  const laneFor = (c: Car) => {
    const key = `${c.from}>${c.to}`;
    let lane = lanes.get(key);
    if (!lane) {
      lane = laneOf(town, c.from, c.to);
      lanes.set(key, lane);
    }
    return lane;
  };
  const { carLength } = TUNING.traffic;

  // New cars when the town is quieter than it wants to be.
  t.spawnIn -= dt;
  if (t.spawnIn <= 0 && t.cars.length < want && roads.length > 0) {
    const [r1, s1] = nextRandom(t.seed);
    const [r2, s2] = nextRandom(s1);
    t.seed = s2;
    spawnCar(town, t, roads[Math.floor(r1 * roads.length)].id, r2 < 0.5);
    t.spawnIn = TUNING.traffic.spawnEveryS;
  }

  const gone = new Set<number>();
  for (const car of t.cars) {
    const lane = laneFor(car);

    // Honk: a short courtesy delay, then pull onto the shoulder and stop for a moment.
    if (car.yieldIn > 0) {
      car.yieldIn -= dt;
      if (car.yieldIn <= 0) car.asideFor = TUNING.honk.asideS;
    } else if (car.asideFor > 0) car.asideFor -= dt;
    const aside = car.asideFor > 0;
    car.aside += ((aside ? 1 : 0) - car.aside) * Math.min(1, dt * 5);

    if (car.spin > 0) {
      car.spin -= dt;
      car.angle += dt * 14;
      car.v = 0;
    } else if (aside) {
      car.v = Math.max(0, car.v - TUNING.traffic.brake * dt);
    } else {
      // The nearest thing ahead in this lane: another car, or the truck.
      let gap: number | null = null;
      let dv = 0;
      for (const o of t.cars) {
        if (o === car || o.roadId !== car.roadId || o.from !== car.from || o.s <= car.s) continue;
        if (o.asideFor > 0 && o.aside > 0.5) continue; // on the shoulder, out of the way
        const g = o.s - car.s - carLength;
        if (gap === null || g < gap) {
          gap = g;
          dv = car.v - o.v;
        }
      }
      const along = (truck.x - lane.ax) * lane.ux + (truck.y - lane.ay) * lane.uy;
      const side = (truck.x - lane.ax) * lane.nx + (truck.y - lane.ay) * lane.ny;
      if (along > car.s && Math.abs(side - TUNING.road.lane) < TRUCK_RADIUS + 20) {
        const g = along - car.s - carLength / 2 - TRUCK_RADIUS;
        if (gap === null || g < gap) {
          gap = g;
          dv = car.v - (truck.vx * lane.ux + truck.vy * lane.uy);
        }
      }
      car.v = Math.max(0, car.v + idm(car.v, car.v0, gap, dv) * dt);
    }
    car.s += car.v * dt;

    // The end of the road: leave the town, or turn onto another road from this building.
    if (car.s >= lane.end) {
      car.s = lane.end;
      if (t.cars.length - gone.size > want || !roads.some((r) => r.id === car.roadId)) {
        gone.add(car.id);
        continue;
      }
      const choices = roads.filter(
        (r) => r.id !== car.roadId && (r.a === car.to || r.b === car.to),
      );
      const [r, next] = nextRandom(t.seed);
      t.seed = next;
      const road = choices.length > 0 ? choices[Math.floor(r * choices.length)] : null;
      const from = car.to;
      const to = road ? (road.a === from ? road.b : road.a) : car.from;
      const roadId = road ? road.id : car.roadId;
      const nextLane = laneOf(town, from, to);
      // Yield: a car already entering that road goes first.
      if (entranceBusy(t.cars, roadId, from, nextLane)) {
        car.v = 0;
        car.wait += dt;
      } else {
        Object.assign(car, { roadId, from, to, s: nextLane.start, wait: 0 });
        lanes.set(`${from}>${to}`, nextLane);
      }
    }
    place(car, laneFor(car));

    if (car.spin <= 0 && Math.hypot(car.x - truck.x, car.y - truck.y) < CAR_RADIUS + TRUCK_RADIUS) {
      car.spin = 0.8;
      bumps.push({ x: car.x, y: car.y });
    }
  }
  if (gone.size > 0) t.cars = t.cars.filter((c) => !gone.has(c.id));
  return { traffic: t, bumps };
}

/**
 * The truck honks: cars ahead of it, near its path, pull aside after a short delay.
 * Returns the next cars and how many heard it.
 */
export function honkAt(cars: readonly Car[], truck: TruckLike): { cars: Car[]; heard: number } {
  const hx = Math.cos(truck.angle);
  const hy = Math.sin(truck.angle);
  const { range, halfWidth, delayS } = TUNING.honk;
  let heard = 0;
  const next = cars.map((c) => {
    const rx = c.x - truck.x;
    const ry = c.y - truck.y;
    const ahead = rx * hx + ry * hy;
    const off = Math.abs(rx * hy - ry * hx);
    if (ahead > 0 && ahead < range && off < halfWidth && c.asideFor <= 0 && c.yieldIn <= 0) {
      heard += 1;
      return { ...c, yieldIn: delayS };
    }
    return c;
  });
  return { cars: next, heard };
}
