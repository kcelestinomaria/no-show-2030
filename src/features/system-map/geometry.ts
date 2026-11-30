// Pure map geometry: node boxes, link curves, label placement and overlap checks.
// No React here, so the layout can be unit-tested for every strategy and action set.
// See docs/decisions/0002-map-layout.md.

import { systemNodes } from '../../content/actors';
import type { MapLink, SystemMap } from '../../domain/selectors';
import type { SystemNode } from '../../domain/types';
import { layouts, type Layout, type Point } from './layouts';

export type { Point } from './layouts';

/** Font sizes in map units. The map scales with its container. */
export const FONT = { node: 13.5, label: 12 } as const;
export const BADGE_RADIUS = 8;

// Average glyph width for Geist, in em, measured in Chrome on the preview page (labels
// up to 0.49, node names up to 0.58 at their heavier weight) plus a margin. Too high
// wastes space; too low lets text spill out of its box, which the preview page flags.
const CHAR_EM = { node: 0.62, label: 0.54 } as const;
const NODE_PAD_X = 14;
const NODE_LINE = 17;
const NODE_PAD_Y = 9;
const LABEL_PAD_X = 8;
const LABEL_H = 20;
const BADGE_R = BADGE_RADIUS;
/** Gap between parallel links between the same two nodes. */
const PARALLEL_GAP = 30;
/** Space between a node's edge and the start or tip of a link. */
const LINK_GAP = 5;
const WRAP_AT = 14;
const HERO = 'scania';

export interface Box {
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NodeGeometry extends Box {
  id: string;
  name: string;
  kind: SystemNode['kind'];
  /** Scania, the player's company, is drawn filled. */
  hero: boolean;
  lines: string[];
}

export interface LinkGeometry {
  link: MapLink;
  d: string;
  start: Point;
  control: Point;
  end: Point;
}

export interface LabelGeometry extends Box {
  linkId: string;
  text: string;
}

export interface MapGeometry {
  width: number;
  height: number;
  /** In reading order (top to bottom, then left to right), which is also the focus order. */
  nodes: NodeGeometry[];
  links: LinkGeometry[];
  /** Labels that fit without overlapping. A link without one shows its label on hover. */
  labels: LabelGeometry[];
  /** Status badges for new and changed links whose label did not fit. */
  badges: (Point & { linkId: string })[];
}

const nodeById = new Map(systemNodes.map((n) => [n.id, n]));

export function textWidth(text: string, kind: keyof typeof FONT): number {
  return text.length * FONT[kind] * CHAR_EM[kind];
}

/** Splits a long name into two balanced lines. */
export function wrapName(name: string, at = WRAP_AT): string[] {
  const words = name.split(' ');
  if (name.length <= at || words.length < 2) return [name];
  let best = [name];
  let bestLongest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longest = Math.max(...lines.map((l) => l.length));
    if (longest < bestLongest) {
      best = lines;
      bestLongest = longest;
    }
  }
  return best;
}

function nodeGeometry(id: string, at: Point): NodeGeometry {
  const node = nodeById.get(id);
  const name = node?.name ?? id;
  const lines = wrapName(name);
  const w = Math.max(...lines.map((l) => textWidth(l, 'node'))) + NODE_PAD_X * 2;
  const h = lines.length * NODE_LINE + NODE_PAD_Y * 2;
  return {
    id,
    name,
    kind: node?.kind ?? 'actor',
    hero: id === HERO,
    lines,
    x: at.x,
    y: at.y,
    w,
    h,
  };
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

const statusOrder = { existing: 0, changed: 1, new: 2 } as const;

/**
 * The sideways offset of each link from the straight line between its two nodes.
 * Worked out from the full strategy (every action chosen), so a link keeps the same
 * curve whichever actions are on, and toggling an action never moves the others.
 */
export function parallelOffsets(frame: SystemMap): Map<string, number> {
  const groups = new Map<string, MapLink[]>();
  for (const link of frame.links) {
    const key = pairKey(link.from, link.to);
    groups.set(key, [...(groups.get(key) ?? []), link]);
  }
  const offsets = new Map<string, number>();
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
    sorted.forEach((link, i) => offsets.set(link.id, (i - (sorted.length - 1) / 2) * PARALLEL_GAP));
  }
  return offsets;
}

/** Where a ray from the box centre towards `toward` leaves the box, plus a gap. */
function exitPoint(box: Box, toward: Point, gap: number): Point {
  const dx = toward.x - box.x;
  const dy = toward.y - box.y;
  const len = Math.hypot(dx, dy) || 1;
  const t = Math.min(
    dx === 0 ? Infinity : box.w / 2 / Math.abs(dx),
    dy === 0 ? Infinity : box.h / 2 / Math.abs(dy),
  );
  return { x: box.x + dx * t + (dx / len) * gap, y: box.y + dy * t + (dy / len) * gap };
}

export function pointAt(g: Pick<LinkGeometry, 'start' | 'control' | 'end'>, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * g.start.x + 2 * u * t * g.control.x + t * t * g.end.x,
    y: u * u * g.start.y + 2 * u * t * g.control.y + t * t * g.end.y,
  };
}

function linkGeometry(link: MapLink, from: Box, to: Box, offset: number): LinkGeometry {
  // The offset is measured against the pair in id order, so A→B and B→A between the
  // same two nodes bend to opposite sides instead of drawing on top of each other.
  const [p, q] = link.from < link.to ? [from, to] : [to, from];
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = Math.hypot(dx, dy) || 1;
  const normal = { x: -dy / len, y: dx / len };
  // A quadratic curve's apex sits halfway to its control point.
  const control = {
    x: (from.x + to.x) / 2 + normal.x * offset * 2,
    y: (from.y + to.y) / 2 + normal.y * offset * 2,
  };
  const start = exitPoint(from, control, LINK_GAP);
  const end = exitPoint(to, control, LINK_GAP + (link.direction === 'two-way' ? 0 : 1));
  const r = (n: number) => Math.round(n * 10) / 10;
  const d = `M${r(start.x)} ${r(start.y)} Q${r(control.x)} ${r(control.y)} ${r(end.x)} ${r(end.y)}`;
  return { link, d, start, control, end };
}

export function overlaps(a: Box, b: Box, pad = 0): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.w + b.w + pad * 2 && Math.abs(a.y - b.y) * 2 < a.h + b.h + pad * 2
  );
}

function inside(box: Box, width: number, height: number): boolean {
  return (
    box.x - box.w / 2 >= 0 &&
    box.y - box.h / 2 >= 0 &&
    box.x + box.w / 2 <= width &&
    box.y + box.h / 2 <= height
  );
}

export function labelSize(link: MapLink): { w: number; h: number } {
  const icon = link.status === 'existing' ? 0 : 16;
  return { w: textWidth(link.label, 'label') + LABEL_PAD_X * 2 + icon, h: LABEL_H };
}

// Along the curve, the middle first, then outwards.
const LABEL_STOPS = [0.5, 0.42, 0.58, 0.34, 0.66, 0.27, 0.73];
// Badges are small, so they search the whole curve in fine steps, middle first.
const BADGE_STOPS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7].map((k) => 0.5 + k * 0.05);
const labelPriority = { changed: 0, new: 1, existing: 2 } as const;

/**
 * Greedy label placement: changed links first, then new, then today's. A label goes
 * at the first stop along its curve where it hits no node, no other label and stays
 * on the canvas. If none fits, the label waits for hover, and a new or changed link
 * gets a small badge instead, so its status is still visible.
 *
 * The map runs this again for just one node's links while that node is focused, so
 * the focused node can show labels that had no room in the full picture.
 */
export function placeLabels(
  nodes: readonly Box[],
  links: readonly LinkGeometry[],
  width: number,
  height: number,
): Pick<MapGeometry, 'labels' | 'badges'> {
  const labels: LabelGeometry[] = [];
  const badges: MapGeometry['badges'] = [];
  const byPriority = [...links].sort(
    (a, b) => labelPriority[a.link.status] - labelPriority[b.link.status],
  );
  for (const g of byPriority) {
    const size = labelSize(g.link);
    const placed = LABEL_STOPS.map((t) => ({ ...pointAt(g, t), ...size })).find(
      (box) =>
        inside(box, width, height) &&
        !nodes.some((n) => overlaps(box, n, 4)) &&
        !labels.some((l) => overlaps(box, l, 2)),
    );
    if (placed) labels.push({ ...placed, linkId: g.link.id, text: g.link.label });
  }
  const badgeBox = (p: Point) => ({ ...p, w: BADGE_R * 2, h: BADGE_R * 2 });
  for (const g of byPriority) {
    if (g.link.status === 'existing' || labels.some((l) => l.linkId === g.link.id)) continue;
    const spot = BADGE_STOPS.map((t) => badgeBox(pointAt(g, t))).find(
      (box) =>
        !nodes.some((n) => overlaps(box, n, 3)) &&
        !labels.some((l) => overlaps(box, l, 2)) &&
        !badges.some((b) => overlaps(box, badgeBox(b), 2)),
    );
    if (spot) badges.push({ x: spot.x, y: spot.y, linkId: g.link.id });
  }
  return { labels, badges };
}

/**
 * Lays out the map for one strategy.
 *
 * @param optionId the chosen strategy, which picks the position table
 * @param map the links to draw now (from `buildSystemMap` with the chosen actions)
 * @param frame the strategy with every action chosen, which fixes the curves
 */
export function layoutMap(optionId: string, map: SystemMap, frame: SystemMap = map): MapGeometry {
  const layout: Layout = layouts[optionId] ?? fallbackLayout(frame.nodeIds);
  const { width, height } = layout;

  const nodes = map.nodeIds
    .map((id) => nodeGeometry(id, layout.positions[id] ?? fallbackPosition(id, frame, layout)))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const boxes = new Map(nodes.map((n) => [n.id, n]));

  const offsets = parallelOffsets(frame);
  const links = map.links.map((link) =>
    linkGeometry(link, boxes.get(link.from)!, boxes.get(link.to)!, offsets.get(link.id) ?? 0),
  );

  const { labels, badges } = placeLabels(nodes, links, width, height);
  return { width, height, nodes, links, labels, badges };
}

// ── Fallbacks: a strategy or node without a hand-made position still renders. ──

function fallbackLayout(nodeIds: readonly string[]): Layout {
  const width = 960;
  const height = 600;
  const positions: Record<string, Point> = {};
  nodeIds.forEach((id, i) => {
    const a = (i / nodeIds.length) * Math.PI * 2 - Math.PI / 2;
    positions[id] = { x: width / 2 + Math.cos(a) * 360, y: height / 2 + Math.sin(a) * 220 };
  });
  return { width, height, positions };
}

function fallbackPosition(id: string, frame: SystemMap, layout: Layout): Point {
  return (
    fallbackLayout(frame.nodeIds).positions[id] ?? { x: layout.width / 2, y: layout.height / 2 }
  );
}

// ── Checks, used by the tests (C14) and the preview page ──

export interface LayoutIssue {
  kind: 'node-overlap' | 'label-overlap' | 'label-on-node' | 'link-through-node' | 'off-canvas';
  ids: string[];
}

export function findLayoutIssues(g: MapGeometry): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  g.nodes.forEach((a, i) => {
    if (!inside(a, g.width, g.height)) issues.push({ kind: 'off-canvas', ids: [a.id] });
    for (const b of g.nodes.slice(i + 1)) {
      if (overlaps(a, b, 8)) issues.push({ kind: 'node-overlap', ids: [a.id, b.id] });
    }
  });
  g.labels.forEach((a, i) => {
    for (const b of g.labels.slice(i + 1)) {
      if (overlaps(a, b)) issues.push({ kind: 'label-overlap', ids: [a.linkId, b.linkId] });
    }
    for (const n of g.nodes) {
      if (overlaps(a, n)) issues.push({ kind: 'label-on-node', ids: [a.linkId, n.id] });
    }
  });
  // A curve must not cross a node it does not connect.
  for (const l of g.links) {
    for (const n of g.nodes) {
      if (n.id === l.link.from || n.id === l.link.to) continue;
      const hit = Array.from({ length: 41 }, (_, i) => pointAt(l, i / 40)).some((p) =>
        overlaps({ ...p, w: 0, h: 0 }, n, 2),
      );
      if (hit) issues.push({ kind: 'link-through-node', ids: [l.link.id, n.id] });
    }
  }
  return issues;
}
