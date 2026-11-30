import { useEffect, useRef } from 'react';
import { sound } from '../lib/sound';
import { STEP_IDS, stepIndex, type JourneyState } from './journey';

/**
 * Plays a cue for each change in the journey: tick or untick for an action, a click for a
 * strategy, a step sound going forward, and a reveal on reaching the consequences. Screens
 * know nothing about sound. Every cue is silent while sound is off.
 */
export function useJourneySounds(state: JourneyState): void {
  const previous = useRef(state);

  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before === state) return;

    if (state.optionId !== before.optionId) {
      if (state.optionId) sound.play.select();
    } else if (state.actionIds.length > before.actionIds.length) {
      sound.play.tick();
    } else if (state.actionIds.length < before.actionIds.length) {
      sound.play.untick();
    }

    if (stepIndex(state.step) > stepIndex(before.step)) {
      if (state.step === STEP_IDS[STEP_IDS.length - 1]) sound.play.reveal();
      else sound.play.step();
    }
  }, [state]);
}
