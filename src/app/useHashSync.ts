import { useEffect, type Dispatch } from 'react';
import { fromHash, toHash } from './hash';
import type { JourneyAction, JourneyState } from './journey';

/** Reads the journey from the URL hash at start-up. */
export function readJourneyFromUrl(): JourneyState {
  return fromHash(window.location.hash);
}

/**
 * Keeps the URL hash and the journey in step, both ways.
 *
 * A new step gets a new history entry, so the browser's Back button goes back a step.
 * A changed choice on the same step replaces the entry, so Back does not undo ticks one by
 * one. A URL that was not valid is replaced by its corrected form.
 */
export function useHashSync(state: JourneyState, dispatch: Dispatch<JourneyAction>): void {
  useEffect(() => {
    const hash = toHash(state);
    if (window.location.hash === hash) return;
    const sameStep = fromHash(window.location.hash).step === state.step;
    window.history[sameStep ? 'replaceState' : 'pushState'](null, '', hash);
  }, [state]);

  useEffect(() => {
    // Back, Forward, an edited URL or a followed link. The reducer ignores a load that
    // changes nothing, so the two events firing together cost one render at most.
    const load = () => dispatch({ type: 'load', state: fromHash(window.location.hash) });
    window.addEventListener('popstate', load);
    window.addEventListener('hashchange', load);
    return () => {
      window.removeEventListener('popstate', load);
      window.removeEventListener('hashchange', load);
    };
  }, [dispatch]);
}
