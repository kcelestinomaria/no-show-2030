import type { ComponentType } from 'react';
import { steps } from '../content/copy';
import type { StepId } from './journey';

/**
 * The screen for each step. N4–N8 add theirs here from `features/`. Until then a step
 * shows only its name. When every step has a screen, make this a full Record.
 */
const screens: Partial<Record<StepId, ComponentType>> = {};

export function StepScreen({ step }: { step: StepId }) {
  const Screen = screens[step];
  return Screen ? <Screen /> : <h1>{steps.find((s) => s.id === step)?.label}</h1>;
}
