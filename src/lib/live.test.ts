import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createLiveBus,
  hostClock,
  logDecision,
  memoryLive,
  type LiveOptions,
  type LiveRoom,
  type Received,
} from './live';

const roomId = 'room-1';
const host = { id: 'ada', nickname: 'Ada', seat: 'scania' };
const bo = { id: 'bo', nickname: 'Bo', seat: 'hauliers' };
const options = (me: LiveOptions['me']): LiveOptions => ({ roomId, me, hostId: 'ada' });

afterEach(() => vi.useRealTimers());

describe('the live channel', () => {
  it('lists who is online, and updates when someone leaves', () => {
    const bus = createLiveBus();
    const a = memoryLive(bus, options(host));
    const seen: string[][] = [];
    a.onPresence((players) => seen.push(players.map((p) => p.nickname)));
    const b = memoryLive(bus, options(bo));
    expect(a.online().map((p) => p.nickname)).toEqual(['Ada', 'Bo']);
    b.close();
    expect(seen).toEqual([['Ada', 'Bo'], ['Ada']]);
  });

  it('delivers offers and answers to the other screens, with the sender', () => {
    const bus = createLiveBus();
    const a = memoryLive(bus, options(host));
    const b = memoryLive(bus, options(bo));
    const offers: Received<'offer'>[] = [];
    b.on('offer', (m) => offers.push(m));
    a.send({ type: 'offer', rel: 'r1', decider: 'hauliers', share: 0.6 });
    expect(offers).toEqual([
      expect.objectContaining({ type: 'offer', rel: 'r1', share: 0.6, from: 'ada' }),
    ]);
  });

  it('only takes the clock and game state from the host', () => {
    const bus = createLiveBus();
    const a = memoryLive(bus, options(host));
    const b = memoryLive(bus, options(bo));
    const c = memoryLive(bus, options({ id: 'cy', nickname: 'Cy', seat: null }));
    const clocks: number[] = [];
    c.on('clock', (m) => clocks.push(m.remainingS));
    b.send({ type: 'clock', remainingS: 999, running: true });
    a.send({ type: 'clock', remainingS: 200, running: true });
    expect(clocks).toEqual([200]);
  });

  it('sends the truck at most 4 times a second, always ending on the latest position', () => {
    vi.useFakeTimers();
    const bus = createLiveBus();
    const a = memoryLive(bus, options(host), () => Date.now());
    const b = memoryLive(bus, options(bo));
    const xs: number[] = [];
    b.on('truck', (m) => xs.push(m.x));
    for (let x = 1; x <= 60; x++) {
      a.sendTruck({ x, y: 0, heading: 0 });
      vi.advanceTimersByTime(1000 / 60);
    }
    vi.advanceTimersByTime(500);
    expect(xs.length).toBeLessThanOrEqual(5);
    expect(xs[xs.length - 1]).toBe(60);
  });
});

describe('hostClock', () => {
  function setup(allowedS: number) {
    let t = 0;
    let tick: () => void = () => {};
    const sent: { remainingS: number; running: boolean }[] = [];
    const live = {
      send: (m: { type: string; remainingS: number; running: boolean }) => sent.push(m),
    } as unknown as LiveRoom;
    const clock = hostClock(
      live,
      allowedS,
      () => t,
      (fn) => ((tick = fn), () => {}),
    );
    return { clock, sent, advance: (ms: number) => ((t += ms), tick()) };
  }

  it('counts down, stops while a company decides, and announces each change', () => {
    const { clock, sent, advance } = setup(10);
    clock.start();
    advance(3000);
    clock.pause();
    advance(5000);
    expect(clock.remainingS()).toBe(7);
    clock.resume();
    advance(2000);
    expect(clock.remainingS()).toBe(5);
    expect(sent[0]).toMatchObject({ remainingS: 10, running: true });
    expect(sent.some((m) => !m.running && m.remainingS === 7)).toBe(true);
  });

  it('stops at zero', () => {
    const { clock, sent, advance } = setup(2);
    clock.start();
    advance(5000);
    expect(clock.remainingS()).toBe(0);
    expect(sent[sent.length - 1]).toMatchObject({ remainingS: 0, running: false });
  });
});

describe('logDecision', () => {
  it('saves the answer to the event log under the deciding seat', async () => {
    const insert = vi.fn(async () => ({ error: null }));
    const client = { from: () => ({ insert }) } as unknown as SupabaseClient;
    const decision = { rel: 'r1', decider: 'hauliers', showedUp: true, share: 0.5 };
    expect(await logDecision(client, 'run-1', 12.345, decision)).toBe(true);
    expect(insert).toHaveBeenCalledWith({
      run_id: 'run-1',
      kind: 'decision',
      at_s: 12.35,
      seat_key: 'hauliers',
      payload: decision,
    });
  });
});
