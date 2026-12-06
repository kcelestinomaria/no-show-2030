import { REACH } from './engine';
import type { Town } from './town';

// Rules that sit between the town and the model. Pure, so they can be tested without a screen.

/** Round clock: 25 seconds per delivery, rounded to the nearest 15 seconds (plan, section 3). */
export function roundClockSeconds(deliveries: number): number {
  return Math.max(15, Math.round((25 * deliveries) / 15) * 15);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Half the drawn width of a road, plus a little room for the truck. */
export const ROAD_HALF_WIDTH = 56;
/** Around a building the ground is paved: the truck spawns, picks up and drops off there. */
const YARD = REACH + 40;

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Is a point on a road, or in a building's yard? Every road counts, built or not. */
export function onRoad(town: Town, x: number, y: number): boolean {
  const at = (id: string) => town.buildings.find((b) => b.id === id);
  if (town.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < YARD)) return true;
  return town.roads.some((r) => {
    const a = at(r.a);
    const b = at(r.b);
    return !!a && !!b && distanceToSegment(x, y, a.x, a.y, b.x, b.y) < ROAD_HALF_WIDTH;
  });
}
