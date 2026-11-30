import { steps } from '../content/copy';
import { options } from '../content/options';
import type { Action, Option } from '../domain/types';

// The player's journey: where they are and what they have chosen. Pure, no React.
// Everything else (the chosen option, its actions, what Next allows) is derived.

export type StepId = (typeof steps)[number]['id'];

export const STEP_IDS: readonly StepId[] = steps.map((s) => s.id);

export interface JourneyState {
  step: StepId;
  /** The chosen strategy. One per run. */
  optionId: string | null;
  /** The chosen actions of that strategy, always in the strategy's order. */
  actionIds: readonly string[];
}

export type JourneyAction =
  | { type: 'goTo'; step: StepId }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'chooseStrategy'; optionId: string }
  | { type: 'toggleAction'; actionId: string }
  | { type: 'restart' }
  /** Replace the whole state, for example from the URL. It is sanitised first. */
  | { type: 'load'; state: UncheckedJourney };

/** What the player has chosen. Which steps they can reach depends only on this. */
export type Choices = Pick<JourneyState, 'optionId' | 'actionIds'>;

/** A journey from outside the app, such as the URL, that may not be valid. */
export type UncheckedJourney = Choices & { step: string };

/** Why the player cannot move past a step yet. */
export type Blocker = 'needsStrategy' | 'needsAction';

export const initialJourney: JourneyState = { step: 'intro', optionId: null, actionIds: [] };

export function stepIndex(step: StepId): number {
  return STEP_IDS.indexOf(step);
}

export function isStepId(value: string): value is StepId {
  return (STEP_IDS as readonly string[]).includes(value);
}

export function findOption(optionId: string | null): Option | undefined {
  return options.find((o) => o.id === optionId);
}

/** The chosen actions, in the strategy's order. */
export function chosenActions({ optionId, actionIds }: Choices): Action[] {
  return findOption(optionId)?.actions.filter((a) => actionIds.includes(a.id)) ?? [];
}

/** What stops the player from leaving `step`, given their choices. */
function blockerAt(step: StepId, { optionId, actionIds }: Choices): Blocker | null {
  if (step === 'strategy' && !optionId) return 'needsStrategy';
  if (step === 'actions' && actionIds.length === 0) return 'needsAction';
  return null;
}

/** Why Next is disabled on the current step, or null if it is not. */
export function nextBlocker(state: JourneyState): Blocker | null {
  return blockerAt(state.step, state);
}

/** The furthest step the player's choices allow them to reach. */
export function furthestStep(choices: Choices): StepId {
  return STEP_IDS.find((step) => blockerAt(step, choices)) ?? STEP_IDS[STEP_IDS.length - 1];
}

export function canGoTo(choices: Choices, step: StepId): boolean {
  return stepIndex(step) <= stepIndex(furthestStep(choices));
}

/**
 * Makes any state valid: an unknown strategy is dropped, actions must belong to the
 * chosen strategy (no duplicates, in its order), and the step cannot skip a choice.
 */
export function sanitize(state: UncheckedJourney): JourneyState {
  const option = findOption(state.optionId);
  const actionIds = option
    ? option.actions.map((a) => a.id).filter((id) => state.actionIds.includes(id))
    : [];
  const choices = { optionId: option?.id ?? null, actionIds };
  const wanted = isStepId(state.step) ? state.step : initialJourney.step;
  return { ...choices, step: canGoTo(choices, wanted) ? wanted : furthestStep(choices) };
}

export function sameJourney(a: JourneyState, b: JourneyState): boolean {
  return (
    a.step === b.step &&
    a.optionId === b.optionId &&
    a.actionIds.length === b.actionIds.length &&
    a.actionIds.every((id, i) => id === b.actionIds[i])
  );
}

/** Returns the same object when nothing changes, so React skips the render. */
export function journeyReducer(state: JourneyState, action: JourneyAction): JourneyState {
  switch (action.type) {
    case 'goTo':
      return action.step !== state.step && canGoTo(state, action.step)
        ? { ...state, step: action.step }
        : state;

    case 'next': {
      const next = STEP_IDS[stepIndex(state.step) + 1];
      return next && !nextBlocker(state) ? { ...state, step: next } : state;
    }

    case 'back': {
      const previous = STEP_IDS[stepIndex(state.step) - 1];
      return previous ? { ...state, step: previous } : state;
    }

    case 'chooseStrategy':
      // A new strategy starts with no actions: they belong to the old one.
      return action.optionId !== state.optionId && findOption(action.optionId)
        ? { ...state, optionId: action.optionId, actionIds: [] }
        : state;

    case 'toggleAction': {
      const option = findOption(state.optionId);
      if (!option?.actions.some((a) => a.id === action.actionId)) return state;
      const on = !state.actionIds.includes(action.actionId);
      const actionIds = option.actions
        .map((a) => a.id)
        .filter((id) => (id === action.actionId ? on : state.actionIds.includes(id)));
      return { ...state, actionIds };
    }

    case 'restart':
      return sameJourney(state, initialJourney) ? state : initialJourney;

    case 'load': {
      const next = sanitize(action.state);
      return sameJourney(state, next) ? state : next;
    }
  }
}
