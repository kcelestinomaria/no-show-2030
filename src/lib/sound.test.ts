import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The setting is read when the module loads, so each test loads a fresh copy.
async function loadSound() {
  vi.resetModules();
  return (await import('./sound')).sound;
}

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('sound', () => {
  it('is off by default (decision 5)', async () => {
    expect((await loadSound()).on).toBe(false);
  });

  it('ignores the 3D game’s old setting, which defaulted to on', async () => {
    window.localStorage.setItem('ns2030.sound', '1');
    expect((await loadSound()).on).toBe(false);
  });

  it('remembers the player’s choice', async () => {
    const sound = await loadSound();
    sound.toggle();
    expect(sound.on).toBe(true);
    expect((await loadSound()).on).toBe(true);
    (await loadSound()).setOn(false);
    expect((await loadSound()).on).toBe(false);
  });

  it('tells subscribers when it changes, and stops when they unsubscribe', async () => {
    const sound = await loadSound();
    const listener = vi.fn();
    const unsubscribe = sound.subscribe(listener);
    sound.toggle();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    sound.toggle();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('still works for the visit when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const sound = await loadSound();
    expect(() => sound.toggle()).not.toThrow();
    expect(sound.on).toBe(true);
  });

  it('plays nothing, and does not fail, without Web Audio', async () => {
    const sound = await loadSound();
    sound.setOn(true);
    expect(() => Object.values(sound.play).forEach((cue) => cue())).not.toThrow();
  });
});
