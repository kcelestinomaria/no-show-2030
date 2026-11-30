import { describe, expect, it } from 'vitest';
import { fromHash, toHash } from './hash';
import { initialJourney, type JourneyState } from './journey';

const chosen: JourneyState = {
  step: 'consequences',
  optionId: 'multimodal-logistics',
  actionIds: ['road-rail', 'shared-logistics'],
};

describe('toHash', () => {
  it('writes only the step when nothing is chosen', () => {
    expect(toHash(initialJourney)).toBe('#/intro');
  });

  it('writes the strategy and actions as readable query parameters', () => {
    expect(toHash(chosen)).toBe(
      '#/consequences?strategy=multimodal-logistics&actions=road-rail,shared-logistics',
    );
  });
});

describe('fromHash', () => {
  it('reads back what toHash wrote', () => {
    expect(fromHash(toHash(chosen))).toEqual(chosen);
    expect(fromHash(toHash(initialJourney))).toEqual(initialJourney);
  });

  it('starts on the intro for an empty or bare hash', () => {
    expect(fromHash('')).toEqual(initialJourney);
    expect(fromHash('#')).toEqual(initialJourney);
    expect(fromHash('#/')).toEqual(initialJourney);
  });

  it('accepts a hash without the leading slash', () => {
    expect(fromHash('#leverage').step).toBe('leverage');
  });

  it('corrects a hand-edited or out-of-date link', () => {
    expect(fromHash('#/consequences?strategy=gone&actions=road-rail')).toEqual({
      step: 'strategy',
      optionId: null,
      actionIds: [],
    });
    expect(fromHash('#/actions?strategy=multimodal-logistics&actions=,road-rail,,x')).toEqual({
      step: 'actions',
      optionId: 'multimodal-logistics',
      actionIds: ['road-rail'],
    });
  });
});
