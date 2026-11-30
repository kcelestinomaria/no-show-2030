import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import type { Action, Option } from '../domain/types';
import {
  chosenActions,
  findOption,
  journeyReducer,
  type JourneyAction,
  type JourneyState,
} from './journey';
import { readJourneyFromUrl, useHashSync } from './useHashSync';

export interface Journey {
  state: JourneyState;
  dispatch: Dispatch<JourneyAction>;
  /** The chosen strategy, if any. */
  option: Option | undefined;
  /** The chosen actions. Stable until the choice changes, so the map animates only then. */
  actions: readonly Action[];
}

const JourneyContext = createContext<Journey | null>(null);

/** Holds the one journey store for the whole app and keeps it in the URL. */
export function JourneyProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(journeyReducer, undefined, readJourneyFromUrl);
  useHashSync(state, dispatch);

  const { optionId, actionIds } = state;
  const option = useMemo(() => findOption(optionId), [optionId]);
  const actions = useMemo(() => chosenActions({ optionId, actionIds }), [optionId, actionIds]);
  const journey = useMemo(() => ({ state, dispatch, option, actions }), [state, option, actions]);

  return <JourneyContext.Provider value={journey}>{children}</JourneyContext.Provider>;
}

export function useJourney(): Journey {
  const journey = useContext(JourneyContext);
  if (!journey) throw new Error('useJourney must be used inside <JourneyProvider>.');
  return journey;
}
