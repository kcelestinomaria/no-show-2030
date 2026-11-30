import type { Relationship } from '../domain/types';

/** Today's system, as agreed in docs/decisions/0001-product-decisions.md. */
export const baseline: readonly Relationship[] = [
  { from: 'scania', to: 'hauliers', label: 'sells trucks to', direction: 'one-way' },
  { from: 'hauliers', to: 'customers', label: 'carry freight for', direction: 'one-way' },
  {
    from: 'energy-providers',
    to: 'hauliers',
    label: 'supply fuel and electricity to',
    direction: 'one-way',
  },
  { from: 'banks', to: 'hauliers', label: 'finance trucks for', direction: 'one-way' },
  { from: 'workshops', to: 'hauliers', label: 'maintain trucks for', direction: 'one-way' },
];
