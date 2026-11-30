import type { BaselineRelationship } from '../domain/types';

/** Today's system, as agreed in docs/decisions/0001-product-decisions.md. */
export const baseline: readonly BaselineRelationship[] = [
  {
    id: 'scania-sells-trucks',
    from: 'scania',
    to: 'hauliers',
    label: 'sells trucks to',
    direction: 'one-way',
  },
  {
    id: 'hauliers-carry-freight',
    from: 'hauliers',
    to: 'freight-customers',
    label: 'carry freight for',
    direction: 'one-way',
  },
  {
    id: 'energy-supply',
    from: 'energy-providers',
    to: 'hauliers',
    label: 'supply fuel and electricity to',
    direction: 'one-way',
  },
  {
    id: 'banks-finance',
    from: 'financial-institutions',
    to: 'hauliers',
    label: 'finance trucks for',
    direction: 'one-way',
  },
  {
    id: 'workshops-maintain',
    from: 'workshops',
    to: 'hauliers',
    label: 'maintain trucks for',
    direction: 'one-way',
  },
];
