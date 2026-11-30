import { describe, expect, it } from 'vitest';
import {
  chosenActions,
  furthestStep,
  initialJourney,
  journeyReducer,
  nextBlocker,
  sanitize,
  type JourneyAction,
  type JourneyState,
} from './journey';

const BFU = 'better-freight-utilisation';
const MML = 'multimodal-logistics';

/** Applies actions in order, starting from the initial journey. */
const run = (...actions: JourneyAction[]) => actions.reduce(journeyReducer, initialJourney);

const chosen: JourneyState = {
  step: 'actions',
  optionId: MML,
  actionIds: ['road-rail', 'shared-logistics'],
};

describe('journeyReducer: steps', () => {
  it('starts on the intro with nothing chosen', () => {
    expect(initialJourney).toEqual({ step: 'intro', optionId: null, actionIds: [] });
  });

  it('moves forward and back one step at a time', () => {
    expect(run({ type: 'next' }).step).toBe('leverage');
    expect(run({ type: 'next' }, { type: 'next' }, { type: 'back' }).step).toBe('leverage');
  });

  it('does not go back from the first step or forward from the last', () => {
    expect(run({ type: 'back' })).toBe(initialJourney);
    const last = { ...chosen, step: 'consequences' } as const;
    expect(journeyReducer(last, { type: 'next' })).toBe(last);
  });

  it('stays on Strategy until a strategy is chosen', () => {
    const atStrategy = run({ type: 'next' }, { type: 'next' });
    expect(atStrategy.step).toBe('strategy');
    expect(nextBlocker(atStrategy)).toBe('needsStrategy');
    expect(journeyReducer(atStrategy, { type: 'next' })).toBe(atStrategy);

    const picked = journeyReducer(atStrategy, { type: 'chooseStrategy', optionId: BFU });
    expect(nextBlocker(picked)).toBeNull();
    expect(journeyReducer(picked, { type: 'next' }).step).toBe('actions');
  });

  it('stays on Actions until at least one action is chosen', () => {
    const none = { ...chosen, actionIds: [] };
    expect(nextBlocker(none)).toBe('needsAction');
    expect(journeyReducer(none, { type: 'next' })).toBe(none);
    expect(journeyReducer(chosen, { type: 'next' }).step).toBe('consequences');
  });

  it('jumps back to any earlier step, but not past a missing choice', () => {
    expect(journeyReducer(chosen, { type: 'goTo', step: 'leverage' }).step).toBe('leverage');
    const atIntro = run({ type: 'chooseStrategy', optionId: BFU });
    expect(journeyReducer(atIntro, { type: 'goTo', step: 'actions' }).step).toBe('actions');
    expect(journeyReducer(atIntro, { type: 'goTo', step: 'consequences' })).toBe(atIntro);
  });

  it('restarts with nothing chosen', () => {
    expect(journeyReducer(chosen, { type: 'restart' })).toEqual(initialJourney);
    expect(journeyReducer(initialJourney, { type: 'restart' })).toBe(initialJourney);
  });
});

describe('journeyReducer: choices', () => {
  it('clears the actions when the strategy changes', () => {
    const next = journeyReducer(chosen, { type: 'chooseStrategy', optionId: BFU });
    expect(next).toMatchObject({ optionId: BFU, actionIds: [] });
  });

  it('keeps the actions when the same strategy is chosen again', () => {
    expect(journeyReducer(chosen, { type: 'chooseStrategy', optionId: MML })).toBe(chosen);
  });

  it('ignores an unknown strategy', () => {
    expect(journeyReducer(chosen, { type: 'chooseStrategy', optionId: 'nope' })).toBe(chosen);
  });

  it('toggles actions and keeps them in the strategy’s order', () => {
    const added = journeyReducer(chosen, { type: 'toggleAction', actionId: 'battery-swapping' });
    expect(added.actionIds).toEqual(['road-rail', 'battery-swapping', 'shared-logistics']);
    const removed = journeyReducer(added, { type: 'toggleAction', actionId: 'road-rail' });
    expect(removed.actionIds).toEqual(['battery-swapping', 'shared-logistics']);
  });

  it('ignores an action from another strategy, or with no strategy chosen', () => {
    expect(journeyReducer(chosen, { type: 'toggleAction', actionId: 'fleet-management' })).toBe(
      chosen,
    );
    expect(journeyReducer(initialJourney, { type: 'toggleAction', actionId: 'road-rail' })).toBe(
      initialJourney,
    );
  });
});

describe('journeyReducer: load', () => {
  it('replaces the state with a valid one', () => {
    expect(journeyReducer(initialJourney, { type: 'load', state: chosen })).toEqual(chosen);
  });

  it('returns the same object when nothing changes', () => {
    expect(journeyReducer(chosen, { type: 'load', state: { ...chosen } })).toBe(chosen);
  });
});

describe('sanitize', () => {
  it('drops an unknown strategy and its actions', () => {
    expect(sanitize({ step: 'leverage', optionId: 'nope', actionIds: ['road-rail'] })).toEqual({
      step: 'leverage',
      optionId: null,
      actionIds: [],
    });
  });

  it('keeps only the strategy’s own actions, once each, in its order', () => {
    const state = sanitize({
      step: 'actions',
      optionId: MML,
      actionIds: ['shared-logistics', 'fleet-management', 'road-rail', 'road-rail'],
    });
    expect(state.actionIds).toEqual(['road-rail', 'shared-logistics']);
  });

  it('moves a step that skips a choice back to that choice', () => {
    const noStrategy = { step: 'consequences', optionId: null, actionIds: [] };
    expect(sanitize(noStrategy).step).toBe('strategy');
    expect(sanitize({ step: 'consequences', optionId: MML, actionIds: [] }).step).toBe('actions');
  });

  it('turns an unknown step into the intro', () => {
    expect(sanitize({ ...chosen, step: 'nowhere' }).step).toBe('intro');
  });
});

describe('derived values', () => {
  it('lists the chosen actions in the strategy’s order', () => {
    expect(chosenActions(chosen).map((a) => a.id)).toEqual(['road-rail', 'shared-logistics']);
    expect(chosenActions(initialJourney)).toEqual([]);
  });

  it('knows the furthest step the choices allow', () => {
    expect(furthestStep(initialJourney)).toBe('strategy');
    expect(furthestStep({ optionId: MML, actionIds: [] })).toBe('actions');
    expect(furthestStep(chosen)).toBe('consequences');
  });
});
