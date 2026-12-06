import { describe, expect, it } from 'vitest';
import { conductFactor } from '../../model/conduct';
import { DEFAULTS } from '../../model/params';
import { createPolice, RULES, type Frame } from './police';

const frame = (t: number, over: Partial<Frame> = {}): Frame => ({
  t,
  dt: 0.5,
  onRoad: true,
  speed: 200,
  collided: false,
  honked: false,
  ...over,
});

describe('police', () => {
  it('ignores clean driving', () => {
    const p = createPolice();
    for (let t = 0; t < 60; t += 0.5) expect(p.step(frame(t)).infractions).toEqual([]);
    expect(p.infractions()).toEqual([]);
  });

  it('counts grass once per few seconds, not once per frame', () => {
    const p = createPolice();
    for (let t = 0; t < 6; t += 0.5) p.step(frame(t, { onRoad: false }));
    expect(p.infractions().filter((i) => i.kind === 'grass')).toHaveLength(3);
  });

  it('does not fine a parked truck for being on the grass', () => {
    const p = createPolice();
    for (let t = 0; t < 30; t += 0.5) p.step(frame(t, { onRoad: false, speed: 0 }));
    expect(p.infractions()).toEqual([]);
  });

  it('counts one collision per cooldown', () => {
    const p = createPolice();
    for (let t = 0; t < 1; t += 0.5) p.step(frame(t, { collided: true }));
    expect(p.infractions().filter((i) => i.kind === 'collision')).toHaveLength(1);
  });

  it('allows a few honks and fines spam', () => {
    const p = createPolice();
    for (let k = 0; k < RULES.hornLimit; k++) p.step(frame(k * 0.5, { honked: true }));
    expect(p.infractions()).toHaveLength(0);
    p.step(frame(2, { honked: true }));
    expect(p.infractions().map((i) => i.kind)).toEqual(['horn']);
  });

  it('does not fine speeding when there is no limit', () => {
    const p = createPolice();
    for (let t = 0; t < 5; t += 0.5) p.step(frame(t, { speed: 9999 }));
    expect(p.infractions()).toEqual([]);
  });

  it('fines speeding on the road, not on the grass', () => {
    const fast = createPolice();
    for (let t = 0; t < 3; t += 0.5) fast.step(frame(t, { speed: 300, limit: 200 }));
    expect(fast.infractions().map((i) => i.kind)).toContain('speeding');
    const grass = createPolice();
    for (let t = 0; t < 1.5; t += 0.5)
      grass.step(frame(t, { speed: 300, limit: 200, onRoad: false }));
    expect(grass.infractions().map((i) => i.kind)).not.toContain('speeding');
  });

  it('sends a patrol after repeat offences, tickets a truck that stops, and keeps the true times', () => {
    const p = createPolice();
    let t = 0;
    let phase = 'away';
    while (phase === 'away' && t < 30) {
      phase = p.step(frame(t, { collided: true })).patrol.phase;
      t += 2;
    }
    expect(phase).toBe('chasing');
    const before = p.infractions().map((i) => i.at);

    let ticketed = false;
    for (let k = 0; k < 10 && !ticketed; k++, t += 0.5) {
      ticketed = p.step(frame(t, { speed: 0 })).ticket;
    }
    expect(ticketed).toBe(true);
    expect(p.infractions().map((i) => i.at)).toEqual(before);
    expect(p.step(frame(t)).patrol.phase).toBe('away');
  });

  it('counts a truck that will not stop as one more infraction', () => {
    const p = createPolice();
    let t = 0;
    while (p.step(frame(t, { collided: true })).patrol.phase === 'away') t += 2;
    const n = p.infractions().length;
    for (let k = 0; k < RULES.chasePatience * 2 + 2; k++, t += 0.5) p.step(frame(t));
    expect(p.infractions().length).toBeGreaterThan(n);
  });

  it('never takes more than the cap off the score', () => {
    const p = createPolice();
    for (let t = 0; t < 400; t += 0.5)
      p.step(frame(t, { onRoad: false, collided: true, honked: true }));
    expect(conductFactor(p.infractions(), DEFAULTS)).toBeCloseTo(0.9, 10);
  });
});
