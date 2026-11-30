import type { Actor, SystemElement, SystemNode } from '../domain/types';

// Baseline actors only. The brief's other actors, system elements and name
// variants are still to be added (L6).
export const actors = [
  { kind: 'actor', id: 'scania', name: 'Scania', category: 'manufacturer' },
  { kind: 'actor', id: 'hauliers', name: 'Hauliers', category: 'transport' },
  { kind: 'actor', id: 'customers', name: 'Customers', category: 'customer' },
  { kind: 'actor', id: 'energy-providers', name: 'Energy providers', category: 'energy' },
  { kind: 'actor', id: 'banks', name: 'Banks', category: 'finance' },
  { kind: 'actor', id: 'workshops', name: 'Workshops', category: 'service' },
] as const satisfies readonly Actor[];

export const systemElements: readonly SystemElement[] = [];

export const systemNodes: readonly SystemNode[] = [...actors, ...systemElements];
