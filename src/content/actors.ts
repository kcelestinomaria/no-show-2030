import type { Actor, SystemElement, SystemNode } from '../domain/types';

// `aliases` records every other name the brief uses. A name that covers two actors,
// such as "Hauliers and truck drivers", is split into both.
export const actors: readonly Actor[] = [
  { kind: 'actor', id: 'scania', name: 'Scania', category: 'manufacturer' },
  {
    kind: 'actor',
    id: 'hauliers',
    name: 'Hauliers',
    category: 'transport',
    aliases: ['Hauliers and fleet owners', 'Fleet owners'],
  },
  {
    kind: 'actor',
    id: 'freight-customers',
    name: 'Freight customers',
    category: 'customer',
    aliases: ['Customers'],
  },
  { kind: 'actor', id: 'energy-providers', name: 'Energy providers', category: 'energy' },
  {
    kind: 'actor',
    id: 'financial-institutions',
    name: 'Financial institutions',
    category: 'finance',
    aliases: ['Banks'],
  },
  {
    kind: 'actor',
    id: 'workshops',
    name: 'Workshops',
    category: 'service',
    aliases: ['Workshops and service centres'],
  },
  {
    kind: 'actor',
    id: 'drivers',
    name: 'Drivers',
    category: 'transport',
    aliases: ['Truck drivers'],
  },
  { kind: 'actor', id: 'technology-providers', name: 'Technology providers', category: 'service' },
  { kind: 'actor', id: 'logistics-platforms', name: 'Logistics platforms', category: 'service' },
  { kind: 'actor', id: 'railway-operators', name: 'Railway operators', category: 'transport' },
  { kind: 'actor', id: 'waterway-operators', name: 'Waterway operators', category: 'transport' },
  { kind: 'actor', id: 'terminal-operators', name: 'Terminal operators', category: 'transport' },
  {
    kind: 'actor',
    id: 'logistics-companies',
    name: 'Logistics companies',
    category: 'transport',
    aliases: ['Logistics providers', 'Logistics partners'],
  },
  {
    kind: 'actor',
    id: 'battery-suppliers',
    name: 'Battery suppliers',
    category: 'manufacturer',
    aliases: [
      'Battery manufacturers and suppliers',
      'Battery manufacturers',
      'Battery specialists',
    ],
  },
  {
    kind: 'actor',
    id: 'retailers',
    name: 'Retailers',
    category: 'customer',
    aliases: ['Retailers and e-commerce companies'],
  },
  { kind: 'actor', id: 'consumers', name: 'Consumers', category: 'customer' },
  {
    kind: 'actor',
    id: 'warehouses',
    name: 'Warehousing and distribution centres',
    category: 'service',
  },
  {
    kind: 'actor',
    id: 'component-suppliers',
    name: 'Component suppliers',
    category: 'manufacturer',
    aliases: ['Suppliers'],
  },
  { kind: 'actor', id: 'remanufacturers', name: 'Remanufacturing facilities', category: 'service' },
  { kind: 'actor', id: 'energy-storage', name: 'Energy storage companies', category: 'energy' },
  { kind: 'actor', id: 'recyclers', name: 'Recycling companies', category: 'service' },
];

export const systemElements: readonly SystemElement[] = [
  {
    kind: 'element',
    id: 'coordination-platform',
    name: 'Coordination platform',
    aliases: ['Scania’s coordination platform', 'Platform', 'Logistics platform'],
  },
  { kind: 'element', id: 'logistics-chain', name: 'Logistics chain' },
  {
    kind: 'element',
    id: 'transport-partners',
    name: 'Transport partners',
    aliases: ['All transport partners', 'Transport operators', 'Partners'],
  },
  {
    kind: 'element',
    id: 'swapping-facilities',
    name: 'Battery-swapping facilities',
    aliases: ['Battery charging facilities'],
  },
  { kind: 'element', id: 'consolidated-loads', name: 'Consolidated freight loads' },
  { kind: 'element', id: 'spare-parts-market', name: 'Scania spare-parts market' },
  {
    kind: 'element',
    id: 'battery-sorting',
    name: 'Battery sorting',
    aliases: ['Suitable batteries', 'Unsuitable batteries'],
  },
  { kind: 'element', id: 'second-life', name: 'Second-life applications' },
  {
    kind: 'element',
    id: 'recovered-materials',
    name: 'Recovered materials',
    aliases: ['Material recovery'],
  },
  { kind: 'element', id: 'new-batteries', name: 'New battery production' },
];

export const systemNodes: readonly SystemNode[] = [...actors, ...systemElements];
