import { readSetting, writeSetting } from './storage';

/**
 * Optional sound, off by default and remembered (docs/decisions/0001, decision 5).
 * Every cue is a few synthesised tones, so there are no audio files to load. Adapted from
 * the 3D game's sound kit (legacy/src-3d/ui/sfx.ts).
 */

// A new key: the 3D game's key defaulted to on, and returning players must start silent.
const KEY = 'ns2030.v2.sound';

let on = readSetting(KEY) === 'on';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const listeners = new Set<() => void>();

function audio(): AudioContext | null {
  if (!on || typeof window === 'undefined') return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

interface ToneOptions {
  type?: OscillatorType;
  /** Seconds from now. */
  at?: number;
  gain?: number;
}

function tone(
  freq: number,
  duration: number,
  { type = 'sine', at = 0, gain = 0.4 }: ToneOptions = {},
) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + at;
  const osc = a.createOscillator();
  const env = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export const sound = {
  get on(): boolean {
    return on;
  },
  setOn(value: boolean): void {
    if (value === on) return;
    on = value;
    writeSetting(KEY, on ? 'on' : 'off');
    listeners.forEach((notify) => notify());
    if (on) sound.play.tick();
  },
  toggle(): void {
    sound.setOn(!on);
  },
  /** For useSyncExternalStore. Returns the unsubscribe function. */
  subscribe(notify: () => void): () => void {
    listeners.add(notify);
    return () => listeners.delete(notify);
  },

  /** The cues. Each is silent while sound is off. */
  play: {
    tick: () => tone(880, 0.07, { type: 'triangle', gain: 0.25 }),
    untick: () => tone(600, 0.07, { type: 'triangle', gain: 0.2 }),
    select: () => tone(1200, 0.06, { gain: 0.2 }),
    step: () => {
      tone(392, 0.12, { type: 'triangle', gain: 0.22 });
      tone(587, 0.16, { type: 'triangle', gain: 0.22, at: 0.07 });
    },
    reveal: () =>
      [523, 659, 784].forEach((f, i) =>
        tone(f, 0.26, { type: 'triangle', gain: 0.22, at: i * 0.09 }),
      ),
  },
};
