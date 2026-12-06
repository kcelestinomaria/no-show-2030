import type { Infraction, InfractionKind, ParamValues } from './types';

const WEIGHT: Record<InfractionKind, string> = {
  grass: 'wGrass',
  collision: 'wCollision',
  horn: 'wHorn',
  speeding: 'wSpeeding',
};

/** C = 1 - min(cap, sum of weight * count). The most conduct can take off is the cap (10%). */
export function conductFactor(infractions: readonly Infraction[], p: ParamValues): number {
  let loss = 0;
  for (const i of infractions) loss += p[WEIGHT[i.kind]] ?? 0;
  return 1 - Math.min(p.conductCap, loss);
}
