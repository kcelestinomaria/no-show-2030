import { BUILDING_RADIUS, type Building, type Town } from './town';
import { TUNING } from './tuning';

// The shape of the world: how big things are, where the roads and their lanes run, and
// whether a point is on the road or on the grass. Pure geometry, shared by the rules, the
// traffic and the drawing.

export const TRUCK_RADIUS = 34;
/** How close the truck must get to a building to pick up or drop off. */
export const REACH = BUILDING_RADIUS + TRUCK_RADIUS + 70;
/** Around a building the ground is paved: the truck spawns, picks up and drops off there. */
export const YARD = REACH + 40;
/** Half the width that counts as road for the truck: the asphalt plus a little slack. */
export const ROAD_HALF_WIDTH = TUNING.road.asphaltHalf + TUNING.road.slack;

export function at(town: Town, id: string): Building {
  const b = town.buildings.find((x) => x.id === id);
  if (!b) throw new Error(`No building ${id}`);
  return b;
}

export function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Is a point on a road, or in a building's yard? Every road counts, built or not. */
export function onRoad(town: Town, x: number, y: number): boolean {
  if (town.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < YARD)) return true;
  return town.roads.some((r) => {
    const a = town.buildings.find((b) => b.id === r.a);
    const b = town.buildings.find((bd) => bd.id === r.b);
    return !!a && !!b && distanceToSegment(x, y, a.x, a.y, b.x, b.y) < ROAD_HALF_WIDTH;
  });
}

/**
 * A road seen from one end: where it starts, the direction along it, and the normal that
 * points to the right-hand lane (traffic keeps right). Screen y points down.
 */
export interface Lane {
  ax: number;
  ay: number;
  /** Unit vector along the road, from `from` to `to`. */
  ux: number;
  uy: number;
  /** Unit vector to the right of travel. */
  nx: number;
  ny: number;
  len: number;
  /** Cars drive between these distances, outside the buildings. */
  start: number;
  end: number;
}

export function laneOf(town: Town, from: string, to: string): Lane {
  const a = at(town, from);
  const b = at(town, to);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const edge = BUILDING_RADIUS + 24;
  return {
    ax: a.x,
    ay: a.y,
    ux,
    uy,
    nx: -uy,
    ny: ux,
    len,
    start: Math.min(edge, len / 2),
    end: Math.max(len - edge, len / 2),
  };
}
