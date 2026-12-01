import { readSetting, writeSetting } from '../../lib/storage';

// Truck Town's sounds: a few synthesised tones, no audio files. Sound is part of the fun
// here, so it starts on (the main game's sound starts off). The mute button is remembered.

const KEY = 'ns2030.play.sound';
let on = readSetting(KEY) !== 'off';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): AudioContext | null {
  if (!on || typeof window === 'undefined') return null;
  if (!ctx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.28;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(
  freq: number,
  dur: number,
  type: OscillatorType = 'triangle',
  at = 0,
  gain = 0.4,
  slideTo?: number,
) {
  const a = audio();
  if (!a || !master) return;
  const t0 = a.currentTime + at;
  const osc = a.createOscillator();
  const env = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  get on() {
    return on;
  },
  toggle() {
    on = !on;
    writeSetting(KEY, on ? 'on' : 'off');
    if (on) sfx.star();
  },
  star: () => {
    tone(1318, 0.09, 'square', 0, 0.12);
    tone(1760, 0.14, 'square', 0.06, 0.12);
  },
  pickup: () => [523, 784].forEach((f, i) => tone(f, 0.14, 'triangle', i * 0.07, 0.3)),
  deliver: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', i * 0.09, 0.32)),
  bump: () => tone(300, 0.25, 'sine', 0, 0.4, 90),
  honk: () => {
    tone(392, 0.32, 'sawtooth', 0, 0.16);
    tone(494, 0.32, 'sawtooth', 0, 0.12);
  },
  done: () =>
    [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) =>
      tone(f, 0.26, 'triangle', i * 0.13, 0.32),
    ),
};
