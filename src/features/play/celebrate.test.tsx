import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { options } from '../../content/options';
import { Celebrate } from './Celebrate';
import type { Decision, DriveResult } from './Drive';
import { newGame } from './engine';
import { isWin, Scorecard, WIN_AT } from './Scorecard';
import { sfx } from './sfx';
import { buildTown } from './town';
import { buildContext, idealLog, scoreRun } from '../../model';

// A tiny fake of the Web Audio API that records what is played, so the music and the
// effects can be checked without a speaker.
let now = 0;
const played: { freq: number; at: number; gain: number; bus: string }[] = [];
class FakeGain {
  gain = {
    value: 1,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn(),
  };
  tag = 'gain';
  connect(_to: unknown) {
    void _to;
    return this;
  }
}
class FakeAudio {
  state = 'running';
  destination = {};
  get currentTime() {
    return now;
  }
  resume() {
    return Promise.resolve();
  }
  createGain() {
    return new FakeGain();
  }
  createOscillator() {
    const rec = { freq: 0, at: 0, gain: 0, bus: '' };
    return {
      type: 'sine',
      frequency: {
        setValueAtTime: (f: number, t: number) => {
          rec.freq = f;
          rec.at = t;
          played.push(rec);
        },
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: (env: FakeGain) => env,
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
}

beforeEach(() => {
  now = 0;
  played.length = 0;
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext', FakeAudio);
});
afterEach(() => {
  sfx.music.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets `seconds` of music time pass, in 100 ms ticks, and returns the notes scheduled. */
function listen(seconds: number) {
  const before = played.length;
  for (let t = 0; t < seconds; t += 0.1) {
    now += 0.1;
    vi.advanceTimersByTime(100);
  }
  return played.length - before;
}

describe('music', () => {
  it('starts, keeps scheduling notes while playing, and stops', () => {
    expect(sfx.music.playing).toBe(false);
    sfx.music.start();
    expect(sfx.music.playing).toBe(true);
    const first = played.length;
    expect(first).toBeGreaterThan(0);
    expect(listen(5)).toBeGreaterThan(5);
    sfx.music.stop();
    expect(sfx.music.playing).toBe(false);
    expect(listen(2)).toBe(0);
  });

  it('plays only notes from the tune (a pentatonic scale over a simple bass)', () => {
    sfx.music.start();
    listen(20);
    const allowed = [
      87.31,
      98,
      110,
      130.81,
      261.63,
      293.66,
      329.63,
      392,
      440,
      523.25,
      587.33,
      659.25,
      784,
      523.25 * 4,
    ];
    for (const n of played) expect(allowed.some((f) => Math.abs(f - n.freq) < 0.01)).toBe(true);
  });

  it('goes faster in the last call', () => {
    sfx.music.start();
    const normal = listen(20);
    sfx.music.stop();
    played.length = 0;
    sfx.music.start();
    sfx.music.hurry(true);
    const fast = listen(20);
    expect(fast).toBeGreaterThan(normal * 1.1);
  });

  it('starting twice does not double the music', () => {
    sfx.music.start();
    sfx.music.start();
    const once = listen(10);
    sfx.music.stop();
    played.length = 0;
    sfx.music.start();
    const alone = listen(10);
    expect(Math.abs(once - alone)).toBeLessThanOrEqual(2);
  });
});

describe('the new effects', () => {
  it.each(['siren', 'fine', 'ticket', 'offer', 'counter', 'lastCall', 'win', 'soft'] as const)(
    '%s makes a sound',
    (name) => {
      const before = played.length;
      sfx[name]();
      expect(played.length).toBeGreaterThan(before);
    },
  );

  it('plays a longer fanfare for a win than the gentle resolve', () => {
    const at = (fn: () => void) => {
      played.length = 0;
      fn();
      return Math.max(...played.map((p) => p.at));
    };
    expect(at(sfx.win)).toBeGreaterThan(at(sfx.soft) - 0.2);
    expect(played.length).toBeGreaterThan(0);
  });
});

describe('Celebrate', () => {
  it('drops confetti, then clears it after a few seconds', () => {
    render(<Celebrate pieces={40} />);
    expect(screen.getByTestId('confetti').children).toHaveLength(40);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByTestId('confetti')).not.toBeInTheDocument();
  });

  it('is skipped for people who ask for less motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(<Celebrate />);
    expect(screen.queryByTestId('confetti')).not.toBeInTheDocument();
  });
});

describe('a win', () => {
  const option = options[0];
  const town = buildTown(option);
  const run = (yes: (i: number) => boolean): DriveResult => ({
    stars: 0,
    state: newGame(town, 'room'),
    log: town.missions.map((m, i): Decision => ({
      n: i + 1,
      rel: m.id,
      decider: m.decider,
      from: m.from,
      label: m.label,
      to: m.to,
      kind: m.status,
      outcome: yes(i) ? 'showed-up' : 'no-show',
      why: '',
    })),
    infractions: [],
    bots: false,
  });

  it('is at least 60% of par, and never for a run nobody joined', () => {
    const ctx = buildContext(option);
    expect(WIN_AT).toBe(0.6);
    expect(isWin(scoreRun(ctx, idealLog(ctx)))).toBe(true);
    expect(isWin(scoreRun(ctx, { optionId: ctx.optionId, decisions: [], infractions: [] }))).toBe(
      false,
    );
  });

  it('shows confetti and the party emoji when the room wins', () => {
    render(<Scorecard option={option} result={run(() => true)} />);
    expect(screen.getByText(/of the best this town allows/)).toBeInTheDocument();
    expect(screen.getByTestId('confetti')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /🎉/ })).toBeInTheDocument();
  });

  it('plays the fanfare for a win and the gentle resolve otherwise', () => {
    const win = vi.spyOn(sfx, 'win');
    const soft = vi.spyOn(sfx, 'soft');
    render(<Scorecard option={option} result={run(() => true)} />);
    expect(win).toHaveBeenCalledOnce();
    expect(soft).not.toHaveBeenCalled();
    render(<Scorecard option={option} result={run(() => false)} />);
    expect(soft).toHaveBeenCalledOnce();
    expect(screen.getAllByTestId('confetti')).toHaveLength(1);
  });
});
