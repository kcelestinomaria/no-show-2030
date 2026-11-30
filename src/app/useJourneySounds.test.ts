import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sound } from '../lib/sound';
import { initialJourney, type JourneyState } from './journey';
import { useJourneySounds } from './useJourneySounds';

const cues = () => ({
  tick: vi.spyOn(sound.play, 'tick').mockImplementation(() => {}),
  untick: vi.spyOn(sound.play, 'untick').mockImplementation(() => {}),
  select: vi.spyOn(sound.play, 'select').mockImplementation(() => {}),
  step: vi.spyOn(sound.play, 'step').mockImplementation(() => {}),
  reveal: vi.spyOn(sound.play, 'reveal').mockImplementation(() => {}),
});

function play(from: JourneyState, to: JourneyState) {
  const { rerender } = renderHook(({ state }) => useJourneySounds(state), {
    initialProps: { state: from },
  });
  rerender({ state: to });
}

const strategy: JourneyState = { step: 'strategy', optionId: null, actionIds: [] };
const actions: JourneyState = {
  step: 'actions',
  optionId: 'multimodal-logistics',
  actionIds: ['road-rail'],
};

let spies: ReturnType<typeof cues>;
beforeEach(() => {
  spies = cues();
});
afterEach(() => vi.restoreAllMocks());

describe('useJourneySounds', () => {
  it('is silent on the first render', () => {
    renderHook(() => useJourneySounds(initialJourney));
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });

  it('clicks when a strategy is chosen', () => {
    play(strategy, { ...strategy, optionId: 'multimodal-logistics' });
    expect(spies.select).toHaveBeenCalledTimes(1);
  });

  it('ticks and unticks with the actions', () => {
    play(actions, { ...actions, actionIds: ['road-rail', 'shared-logistics'] });
    expect(spies.tick).toHaveBeenCalledTimes(1);
    play(actions, { ...actions, actionIds: [] });
    expect(spies.untick).toHaveBeenCalledTimes(1);
  });

  it('plays the step sound going forward, and the reveal on the consequences', () => {
    play(initialJourney, { ...initialJourney, step: 'leverage' });
    expect(spies.step).toHaveBeenCalledTimes(1);
    play(actions, { ...actions, step: 'consequences' });
    expect(spies.reveal).toHaveBeenCalledTimes(1);
    expect(spies.step).toHaveBeenCalledTimes(1);
  });

  it('is silent going back', () => {
    play({ ...actions, step: 'consequences' }, actions);
    for (const spy of Object.values(spies)) expect(spy).not.toHaveBeenCalled();
  });
});
