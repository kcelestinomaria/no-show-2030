import { systemNodes } from '../../content/actors';
import { baseline } from '../../content/baseline';
import { buildSystemMap, type LinkStatus } from '../../domain/selectors';
import type { ActorCategory, Option } from '../../domain/types';
import { layouts } from '../system-map/layouts';

// Truck Town: each strategy's system map, built as a town you can drive around.
// Buildings sit where the map puts its nodes, roads are the relationships, and every
// new or changed relationship is one delivery.

export interface Building {
  id: string;
  name: string;
  emoji: string;
  color: string;
  x: number;
  y: number;
}

/** A road joins two buildings. It carries every relationship between them. */
export interface Road {
  id: string;
  a: string;
  b: string;
  status: LinkStatus;
  /** Ids of today's (baseline) relationships on this road. */
  baselineIds: string[];
}

export interface Mission {
  /** The map link id. */
  id: string;
  from: string;
  to: string;
  label: string;
  status: Exclude<LinkStatus, 'existing'>;
  roadId: string;
  /** Who is asked to show up for this relationship (room mode). */
  decider: string;
  /** For a changed relationship: today's relationship it replaces. */
  replaces?: { id: string; from: string; to: string; label: string };
}

export interface Town {
  optionId: string;
  width: number;
  height: number;
  buildings: Building[];
  roads: Road[];
  missions: Mission[];
  stars: { x: number; y: number }[];
}

/** World units per map unit. */
export const SCALE = 3;
export const MARGIN = 360;
export const BUILDING_RADIUS = 78;

const EMOJI: Record<string, string> = {
  scania: '🏭',
  hauliers: '🚚',
  'freight-customers': '📦',
  'energy-providers': '⚡',
  'financial-institutions': '🏦',
  workshops: '🔧',
  drivers: '👷',
  'technology-providers': '💻',
  'logistics-platforms': '📱',
  'railway-operators': '🚆',
  'waterway-operators': '🚢',
  'terminal-operators': '🏗️',
  'logistics-companies': '🏢',
  'battery-suppliers': '🔋',
  retailers: '🏪',
  consumers: '🏠',
  warehouses: '🏬',
  'component-suppliers': '⚙️',
  remanufacturers: '🛠️',
  'energy-storage': '🔌',
  recyclers: '♻️',
  'coordination-platform': '🧩',
  'logistics-chain': '🔗',
  'transport-partners': '🤝',
  'swapping-facilities': '🔄',
  'consolidated-loads': '🧺',
  'spare-parts-market': '🛒',
  'battery-sorting': '🗂️',
  'second-life': '🌱',
  'recovered-materials': '🪨',
  'new-batteries': '✨',
};

const CATEGORY_COLOR: Record<ActorCategory, string> = {
  manufacturer: '#e8574a',
  transport: '#3d8bd9',
  customer: '#f2a531',
  energy: '#f4cd3a',
  finance: '#4caf7a',
  service: '#9b6fd6',
  public: '#5bbcc4',
  other: '#c48a5b',
};
const ELEMENT_COLOR = '#d98bb3';

export function emojiFor(id: string): string {
  return EMOJI[id] ?? '🏠';
}

export function nameFor(id: string): string {
  return systemNodes.find((n) => n.id === id)?.name ?? id;
}

function colorFor(id: string): string {
  const node = systemNodes.find((n) => n.id === id);
  return node?.kind === 'actor' ? CATEGORY_COLOR[node.category] : ELEMENT_COLOR;
}

/**
 * Who has to show up for a relationship. Scania asks, so it is the other side; when
 * Scania is not involved, the side that has to act (`from`). Only actors decide: a
 * facility or outcome hands the choice to the actor at the other end.
 */
export function deciderFor(from: string, to: string): string {
  const isActor = (id: string) => systemNodes.find((n) => n.id === id)?.kind === 'actor';
  const order = from === 'scania' ? [to, from] : to === 'scania' ? [from, to] : [from, to];
  return order.find((id) => id !== 'scania' && isActor(id)) ?? order.find(isActor) ?? from;
}

const pairId = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** A small seeded random number generator, so a town is the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function buildTown(option: Option): Town {
  const layout = layouts[option.id];
  if (!layout) throw new Error(`No layout for ${option.id}`);
  const map = buildSystemMap(option.actions, baseline);

  const buildings: Building[] = map.nodeIds.map((id) => {
    const p = layout.positions[id] ?? { x: layout.width / 2, y: layout.height / 2 };
    return {
      id,
      name: nameFor(id),
      emoji: emojiFor(id),
      color: colorFor(id),
      x: MARGIN + p.x * SCALE,
      y: MARGIN + p.y * SCALE,
    };
  });

  // One road per pair of buildings. A road is "existing" if any of today's links use it.
  const roads = new Map<string, Road>();
  for (const link of map.links) {
    const id = pairId(link.from, link.to);
    const road = roads.get(id);
    if (!road)
      roads.set(id, { id, a: link.from, b: link.to, status: link.status, baselineIds: [] });
    else if (link.status === 'existing') road.status = 'existing';
  }
  for (const b of baseline) roads.get(pairId(b.from, b.to))?.baselineIds.push(b.id);

  const missions: Mission[] = map.links
    .filter((l) => l.status !== 'existing')
    .map((l) => ({
      id: l.id,
      from: l.from,
      to: l.to,
      label: l.label,
      status: l.status as Mission['status'],
      roadId: pairId(l.from, l.to),
      decider: deciderFor(l.from, l.to),
      replaces: l.changes ? baseline.find((b) => b.id === l.changes) : undefined,
    }));

  const width = layout.width * SCALE + MARGIN * 2;
  const height = layout.height * SCALE + MARGIN * 2;

  // Stars along every road, plus a few scattered on the grass.
  const at = (id: string) => buildings.find((b) => b.id === id)!;
  const stars: { x: number; y: number }[] = [];
  for (const road of roads.values()) {
    const a = at(road.a);
    const b = at(road.b);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.floor((len - BUILDING_RADIUS * 2) / 220);
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      stars.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  const rand = seeded(option.id.length * 97 + option.actions.length);
  for (let i = 0; i < 24; i++) {
    const x = 120 + rand() * (width - 240);
    const y = 120 + rand() * (height - 240);
    if (buildings.some((bd) => Math.hypot(bd.x - x, bd.y - y) < BUILDING_RADIUS + 60)) continue;
    stars.push({ x, y });
  }
  // Drop stars that sit on a building or too close to another star.
  const kept: { x: number; y: number }[] = [];
  for (const s of stars) {
    if (buildings.some((bd) => Math.hypot(bd.x - s.x, bd.y - s.y) < BUILDING_RADIUS + 40)) continue;
    if (kept.some((k) => Math.hypot(k.x - s.x, k.y - s.y) < 90)) continue;
    kept.push(s);
  }

  return {
    optionId: option.id,
    width,
    height,
    buildings,
    roads: [...roads.values()],
    missions,
    stars: kept,
  };
}
