import { readSetting, writeSetting } from '../../lib/storage';

// Truck Town's sounds: a few synthesised tones, no audio files. Sound is part of the fun
// here, so it starts on (the main game's sound starts off). The mute button is remembered.

const KEY = 'ns2030.play.sound';
let on = readSetting(KEY) !== 'off';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;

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
    musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    musicBus.connect(master);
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
  dest?: GainNode | null,
) {
  const a = audio();
  const out = dest ?? master;
  if (!a || !out) return;
  const t0 = a.currentTime + at;
  const osc = a.createOscillator();
  const env = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

// ---- Music: a short, happy loop made of the same synthesised tones. It follows the sound
// button, is quiet under the effects, ducks while a company decides, and speeds up in the
// last 30 seconds of the round ("last call").

const NOTE = {
  C3: 130.81,
  F2: 87.31,
  A2: 110,
  G2: 98,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  G4: 392,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 784,
};
// Four bars of eight eighth-notes: C, Am, F, G. 0 is a rest.
const MELODY: number[][] = [
  [NOTE.E4, 0, NOTE.G4, NOTE.E4, NOTE.C5, 0, NOTE.G4, 0],
  [NOTE.A4, 0, NOTE.C5, NOTE.A4, NOTE.E5, 0, NOTE.C5, 0],
  [NOTE.C5, 0, NOTE.A4, NOTE.C5, NOTE.G4, 0, NOTE.E4, 0],
  [NOTE.D5, 0, NOTE.G4, NOTE.D5, NOTE.G5, NOTE.E5, NOTE.D5, 0],
];
const BASS = [NOTE.C3, NOTE.A2, NOTE.F2, NOTE.G2];

const MUSIC_VOLUME = 0.5;
const DUCKED = 0.18;
let musicTimer = 0;
let musicOn = false;
let step = 0;
let nextAt = 0;
let hurry = false;
let ducked = false;

function musicLevel() {
  return ducked ? DUCKED : MUSIC_VOLUME;
}

function scheduleMusic() {
  const a = audio();
  if (!a || !musicBus) return;
  const eighth = 60 / (hurry ? 138 : 108) / 2;
  if (nextAt < a.currentTime) nextAt = a.currentTime + 0.05;
  while (nextAt < a.currentTime + 0.3) {
    const bar = Math.floor(step / 8) % 4;
    const beat = step % 8;
    const at = nextAt - a.currentTime;
    const m = MELODY[bar][beat];
    if (m) tone(m, eighth * 1.7, 'triangle', at, 0.2, undefined, musicBus);
    if (beat % 4 === 0) tone(BASS[bar], eighth * 3.4, 'sine', at, 0.3, undefined, musicBus);
    if (beat % 2 === 1) tone(NOTE.C5 * 4, 0.03, 'square', at, 0.03, undefined, musicBus);
    step += 1;
    nextAt += eighth;
  }
}

const music = {
  start() {
    const a = audio();
    if (!a || !musicBus || musicOn) return;
    musicOn = true;
    step = 0;
    nextAt = 0;
    musicBus.gain.cancelScheduledValues(a.currentTime);
    musicBus.gain.setValueAtTime(0, a.currentTime);
    musicBus.gain.linearRampToValueAtTime(musicLevel(), a.currentTime + 0.8);
    scheduleMusic();
    musicTimer = window.setInterval(scheduleMusic, 100);
  },
  stop() {
    if (!musicOn) return;
    musicOn = false;
    window.clearInterval(musicTimer);
    if (ctx && musicBus) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setValueAtTime(musicBus.gain.value, ctx.currentTime);
      musicBus.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
    }
    hurry = false;
    ducked = false;
  },
  /** Quieter while a company decides, so the room can talk. */
  duck(on: boolean) {
    ducked = on;
    if (ctx && musicBus && musicOn) {
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.25);
    }
  },
  /** Faster in the last 30 seconds of the round. */
  hurry(on: boolean) {
    hurry = on;
  },
  get playing() {
    return musicOn;
  },
};

export const sfx = {
  get on() {
    return on;
  },
  toggle() {
    on = !on;
    writeSetting(KEY, on ? 'on' : 'off');
    if (on) sfx.star();
    else music.stop();
  },
  music,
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
  /** A patrol car starts chasing: wee-woo, wee-woo. */
  siren: () => {
    tone(660, 0.22, 'square', 0, 0.12, 880);
    tone(880, 0.22, 'square', 0.22, 0.12, 660);
    tone(660, 0.22, 'square', 0.44, 0.12, 880);
    tone(880, 0.22, 'square', 0.66, 0.12, 660);
  },
  /** A fine: a short, low double blip. */
  fine: () => {
    tone(220, 0.12, 'square', 0, 0.18);
    tone(165, 0.2, 'square', 0.12, 0.18);
  },
  /** A ticket is written, and the patrol leaves. */
  ticket: () => {
    tone(880, 0.08, 'square', 0, 0.16);
    tone(660, 0.12, 'square', 0.1, 0.16);
    tone(988, 0.2, 'triangle', 0.24, 0.28);
  },
  /** Scania makes an offer: a coin. */
  offer: () => {
    tone(988, 0.07, 'square', 0, 0.14);
    tone(1319, 0.28, 'square', 0.07, 0.14);
  },
  /** A bot says "too much, how about this". */
  counter: () => {
    tone(392, 0.16, 'triangle', 0, 0.3);
    tone(330, 0.16, 'triangle', 0.16, 0.3);
    tone(392, 0.24, 'triangle', 0.32, 0.3);
  },
  /** Thirty seconds left on the round clock. */
  lastCall: () => [880, 880, 1175].forEach((f, i) => tone(f, 0.14, 'square', i * 0.16, 0.14)),
  /** The room won: a bright fanfare with a held last chord. */
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', i * 0.12, 0.34));
    [784, 1047, 1319].forEach((f) => tone(f, 0.9, 'triangle', 0.55, 0.26));
    [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, 0.12, 'square', 0.7 + i * 0.09, 0.08));
  },
  /** Not a win: a gentle, kind resolve. */
  soft: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'sine', i * 0.2, 0.3)),
};
