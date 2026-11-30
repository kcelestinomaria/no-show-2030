import type { Option } from '../../domain/types';
import { betterFreightUtilisation } from './better-freight-utilisation';
import { circularVehicleLifecycle } from './circular-vehicle-lifecycle';
import { flexibleFreightDemand } from './flexible-freight-demand';
import { multimodalLogistics } from './multimodal-logistics';

export const options: readonly Option[] = [
  betterFreightUtilisation,
  multimodalLogistics,
  flexibleFreightDemand,
  circularVehicleLifecycle,
];
