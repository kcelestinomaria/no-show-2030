// Hand-placed node positions, one table per strategy (C4, docs/decisions/0002-map-layout.md).
// Coordinates are node centres in map units. Every map test checks these tables for
// overlaps across all action combinations, so move a node and run `npm test`.

export interface Point {
  x: number;
  y: number;
}

export interface Layout {
  width: number;
  height: number;
  positions: Record<string, Point>;
}

export const layouts: Record<string, Layout> = {
  'better-freight-utilisation': {
    width: 960,
    height: 600,
    positions: {
      'technology-providers': { x: 150, y: 90 },
      'coordination-platform': { x: 760, y: 90 },
      scania: { x: 150, y: 300 },
      hauliers: { x: 560, y: 300 },
      'freight-customers': { x: 860, y: 300 },
      'energy-providers': { x: 360, y: 520 },
      'financial-institutions': { x: 560, y: 540 },
      workshops: { x: 770, y: 520 },
    },
  },
  'multimodal-logistics': {
    width: 960,
    height: 600,
    positions: {
      'railway-operators': { x: 200, y: 80 },
      'logistics-companies': { x: 760, y: 80 },
      'logistics-chain': { x: 480, y: 190 },
      'freight-customers': { x: 850, y: 200 },
      scania: { x: 130, y: 320 },
      hauliers: { x: 480, y: 320 },
      'transport-partners': { x: 800, y: 420 },
      'swapping-facilities': { x: 330, y: 490 },
      'energy-providers': { x: 90, y: 470 },
      'financial-institutions': { x: 520, y: 545 },
      workshops: { x: 710, y: 540 },
    },
  },
  'flexible-freight-demand': {
    width: 960,
    height: 600,
    positions: {
      'logistics-companies': { x: 300, y: 80 },
      'coordination-platform': { x: 560, y: 80 },
      retailers: { x: 800, y: 50 },
      consumers: { x: 800, y: 240 },
      scania: { x: 130, y: 300 },
      hauliers: { x: 480, y: 300 },
      'energy-providers': { x: 90, y: 430 },
      'freight-customers': { x: 840, y: 440 },
      'consolidated-loads': { x: 330, y: 480 },
      'financial-institutions': { x: 500, y: 550 },
      workshops: { x: 690, y: 550 },
    },
  },
  'circular-vehicle-lifecycle': {
    width: 960,
    height: 640,
    positions: {
      'freight-customers': { x: 100, y: 70 },
      'second-life': { x: 880, y: 50 },
      'energy-storage': { x: 880, y: 160 },
      hauliers: { x: 100, y: 260 },
      scania: { x: 460, y: 260 },
      'battery-sorting': { x: 770, y: 260 },
      recyclers: { x: 880, y: 390 },
      'battery-suppliers': { x: 740, y: 440 },
      'recovered-materials': { x: 880, y: 520 },
      'energy-providers': { x: 70, y: 440 },
      workshops: { x: 330, y: 450 },
      remanufacturers: { x: 540, y: 450 },
      'financial-institutions': { x: 170, y: 580 },
      'component-suppliers': { x: 330, y: 590 },
      'spare-parts-market': { x: 540, y: 590 },
      'new-batteries': { x: 750, y: 590 },
    },
  },
};
