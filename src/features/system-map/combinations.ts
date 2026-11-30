import type { Action, Option } from '../../domain/types';

/** Every non-empty set of an option's actions: 7 for three actions. */
export function actionSubsets(option: Option): Action[][] {
  const { actions } = option;
  const subsets: Action[][] = [];
  for (let mask = 1; mask < 1 << actions.length; mask++) {
    subsets.push(actions.filter((_, i) => mask & (1 << i)));
  }
  return subsets;
}
