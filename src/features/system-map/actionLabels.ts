import type { Option } from '../../domain/types';

/** "1", "2" or "3": an action's place in its strategy, used as a short tag. */
export function actionNumber(option: Option, actionId: string): number {
  return option.actions.findIndex((a) => a.id === actionId) + 1;
}

export function actionTitle(option: Option, actionId: string): string {
  return option.actions.find((a) => a.id === actionId)?.title ?? actionId;
}
