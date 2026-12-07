import { describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import { building, decide, MAX_SPEED, newGame, pause, REACH, step, type GameState } from './engine';
import { buildTown, type Town } from './town';
import {
  drivable,
  honkAt,
  idm,
  rush,
  seedTraffic,
  stepTraffic,
  targetCars,
  type Car,
} from './traffic';
import { TUNING } from './tuning';
import { laneOf, onRoad } from './world';

const town = buildTown(options[0]);
const run = (t: Town, s: GameState, seconds: number, input = { dx: 0, dy: 0 }) => {
  const events = [];
  for (let i = 0; i < seconds * 60; i++) {
    const r = step(t, s, input, 1 / 60);
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
};

/** A grass spot with open grass to its right, away from roads and buildings. */
function grassSpot(t: Town) {
  for (let y = 60; y < t.height; y += 40)
    for (let x = 60; x < t.width - 400; x += 40)
      if ([0, 100, 200, 300, 400].every((d) => !onRoad(t, x + d, y))) return { x, y };
  throw new Error('no grass');
}

describe('N17: roads and grass', () => {
  it('slows the truck on the grass', () => {
    const g = grassSpot(town);
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: g.x, y: g.y } };
    s = run(town, s, 0.5, { dx: 1, dy: 0 }).s;
    expect(s.offRoad).toBe(true);
    expect(Math.hypot(s.truck.vx, s.truck.vy)).toBeLessThan(
      MAX_SPEED * TUNING.truck.grassSpeed + 1,
    );
  });

  it('drives at full speed on the road', () => {
    const r = town.roads[0];
    const a = building(town, r.a);
    const b = building(town, r.b);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: a.x + (b.x - a.x) * 0.3, y: a.y + (b.y - a.y) * 0.3 } };
    const dir = { dx: (b.x - a.x) / len, dy: (b.y - a.y) / len };
    s = run(town, s, 0.4, dir).s;
    expect(s.offRoad).toBe(false);
    expect(Math.hypot(s.truck.vx, s.truck.vy)).toBeGreaterThan(MAX_SPEED * 0.8);
  });
});

describe('N18: traffic', () => {
  it('keeps every car in the right-hand lane of a drivable road', () => {
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: 5, y: 5 } };
    s = run(town, s, 20).s;
    expect(s.traffic.cars.length).toBeGreaterThan(0);
    for (const c of s.traffic.cars) {
      const road = town.roads.find((r) => r.id === c.roadId)!;
      expect(drivable(road, s.built, s.faded)).toBe(true);
      if (c.asideFor > 0) continue;
      const lane = laneOf(town, c.from, c.to);
      const side = (c.x - lane.ax) * lane.nx + (c.y - lane.ay) * lane.ny;
      expect(side).toBeCloseTo(TUNING.road.lane, 0);
    }
  });

  it('never lets a car drive into the one in front', () => {
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: 5, y: 5 } };
    for (let i = 0; i < 60 * 60; i++) {
      s = step(town, s, { dx: 0, dy: 0 }, 1 / 60).state;
      if (i % 30 !== 0) continue;
      const cars = s.traffic.cars;
      for (const a of cars)
        for (const b of cars) {
          if (a === b || a.roadId !== b.roadId || a.from !== b.from) continue;
          expect(Math.abs(a.s - b.s)).toBeGreaterThan(TUNING.traffic.carLength * 0.9);
        }
    }
  });

  it('thickens toward rush hour and thins after it', () => {
    expect(rush(0)).toBeCloseTo(TUNING.traffic.quiet);
    expect(rush(TUNING.traffic.rushPeriodS / 2)).toBeCloseTo(1);
    expect(targetCars(6, TUNING.traffic.rushPeriodS / 2)).toBeGreaterThan(targetCars(6, 0));
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: 5, y: 5 } };
    const quiet = s.traffic.cars.length;
    s = run(town, s, TUNING.traffic.rushPeriodS / 2).s;
    expect(s.traffic.cars.length).toBeGreaterThan(quiet);
  });

  it('follows with the Intelligent Driver Model: brakes for a close car, speeds up on an open road', () => {
    expect(idm(100, 160, null, 0)).toBeGreaterThan(0);
    expect(idm(150, 160, 20, 50)).toBeLessThan(0);
    expect(idm(160, 160, null, 0)).toBeCloseTo(0, 5);
  });

  it('stops behind the truck instead of driving through it', () => {
    const road = town.roads.find((r) => r.status === 'existing')!;
    const t = seedTraffic(town, [], [], 3);
    t.cars = t.cars.filter((c) => c.roadId === road.id).slice(0, 1);
    const car = t.cars[0];
    const lane = laneOf(town, car.from, car.to);
    car.s = lane.start;
    const truck = {
      x: lane.ax + lane.ux * (lane.start + 300) + lane.nx * TUNING.road.lane,
      y: lane.ay + lane.uy * (lane.start + 300) + lane.ny * TUNING.road.lane,
      vx: 0,
      vy: 0,
      angle: 0,
    };
    let traffic = t;
    let bumps = 0;
    for (let i = 0; i < 60 * 8; i++) {
      // Keep it to one car on this road.
      const r = stepTraffic(town, { ...traffic, spawnIn: 99 }, truck, [], [], 0, 1 / 60);
      traffic = { ...r.traffic, cars: r.traffic.cars.filter((c) => c.id === car.id) };
      bumps += r.bumps.length;
    }
    expect(bumps).toBe(0);
    expect(traffic.cars[0].v).toBeLessThan(5);
  });
});

describe('N19: the honk', () => {
  const car = (x: number, y: number): Car => ({
    id: 1,
    roadId: town.roads[0].id,
    from: town.roads[0].a,
    to: town.roads[0].b,
    s: 300,
    v: 100,
    v0: 150,
    color: '#fff',
    spin: 0,
    yieldIn: 0,
    asideFor: 0,
    aside: 0,
    wait: 0,
    x,
    y,
    angle: 0,
    alpha: 1,
  });
  const truck = { x: 1000, y: 1000, vx: 0, vy: 0, angle: 0 };

  it('reaches cars ahead of the truck, not behind or far to the side', () => {
    const { cars, heard } = honkAt(
      [car(1200, 1000), car(800, 1000), car(1200, 1400), car(2000, 1000)],
      truck,
    );
    expect(heard).toBe(1);
    expect(cars.map((c) => c.yieldIn > 0)).toEqual([true, false, false, false]);
  });

  it('pulls a car aside after a short courtesy delay, then lets it drive on', () => {
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: 5, y: 5 } };
    const target = s.traffic.cars[0];
    // Put the truck just behind the car, facing the way it drives.
    const lane = laneOf(town, target.from, target.to);
    const behind = {
      x: target.x - lane.ux * 150,
      y: target.y - lane.uy * 150,
      angle: Math.atan2(lane.uy, lane.ux),
    };
    s = { ...s, truck: { ...s.truck, ...behind } };
    const honked = step(town, s, { dx: 0, dy: 0, honk: true }, 1 / 60);
    expect(honked.events.find((e) => e.type === 'honk')).toMatchObject({ heard: 1 });
    const find = (st: GameState) => st.traffic.cars.find((c) => c.id === target.id)!;
    expect(find(honked.state).asideFor).toBe(0);
    let later = run(town, honked.state, TUNING.honk.delayS + 0.3).s;
    expect(find(later).asideFor).toBeGreaterThan(0);
    later = run(town, later, 0.6).s;
    expect(find(later).aside).toBeGreaterThan(0.5);
    later = run(town, later, TUNING.honk.asideS + 1).s;
    const after = later.traffic.cars.find((c) => c.id === target.id);
    if (after) expect(after.asideFor).toBeLessThanOrEqual(0);
  });
});

describe('N20: the clock', () => {
  const far = (s: GameState) => ({ ...s, truck: { ...s.truck, x: 5, y: 5 } });

  it('has no clock in the simple game', () => {
    const s = run(town, far(newGame(town, 'play')), 2).s;
    expect(s.clock.allowedS).toBeNull();
    expect(s.clock.usedS).toBe(0);
  });

  it('runs while driving, and gives a last call', () => {
    let s = far(newGame(town, 'room'));
    s = { ...s, clock: { ...s.clock, usedS: s.clock.allowedS! - TUNING.clock.lastCallS - 0.5 } };
    const r = run(town, s, 1);
    expect(r.s.clock.usedS).toBeCloseTo(s.clock.usedS + 1, 1);
    expect(r.events.some((e) => e.type === 'lastCall')).toBe(true);
  });

  it('stops while a company decides, but only for the shot clock', () => {
    const m = town.missions[0];
    let s = newGame(town, 'room');
    const at = (id: string, st: GameState) => {
      const b = building(town, id);
      return step(
        town,
        { ...st, truck: { ...st.truck, x: b.x, y: b.y + REACH - 10 } },
        { dx: 0, dy: 0 },
        1 / 60,
      ).state;
    };
    s = at(m.to, at(m.from, s));
    expect(s.asking).toBe(true);
    const before = s.clock.usedS;
    const waited = run(town, s, TUNING.clock.shotClockS - 1);
    expect(waited.s.clock.usedS).toBeCloseTo(before, 5);
    const late = run(town, waited.s, 3);
    expect(late.events.some((e) => e.type === 'shotClock')).toBe(true);
    expect(late.s.clock.usedS).toBeGreaterThan(before + 1.5);
    const answered = decide(town, late.s, 'showed-up').state;
    expect(answered.clock.askS).toBe(0);
  });

  it('ends the round when time is up', () => {
    let s = far(newGame(town, 'room'));
    s = { ...s, clock: { ...s.clock, usedS: s.clock.allowedS! - 0.5 } };
    const r = run(town, s, 1);
    expect(r.events.some((e) => e.type === 'timeup')).toBe(true);
    expect(r.s.done).toBe(true);
    expect(r.s.clock.timeUp).toBe(true);
    expect(r.s.clock.usedS).toBe(r.s.clock.allowedS);
  });

  it('freezes everything while paused', () => {
    let s = far(newGame(town, 'room'));
    s = run(town, s, 1).s;
    const paused = pause(s, true);
    const r = run(town, paused, 3, { dx: 1, dy: 0 });
    expect(r.s).toBe(paused);
    expect(r.events).toHaveLength(0);
    expect(run(town, pause(r.s, false), 1).s.clock.usedS).toBeGreaterThan(s.clock.usedS);
  });
});
