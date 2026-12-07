import { TUNING } from './tuning';

// Rules that sit between the town and the model. Pure, so they can be tested without a screen.
// The road geometry lives in world.ts; it is re-exported here for older imports.
export { onRoad, ROAD_HALF_WIDTH } from './world';

/** Round clock: 25 seconds per delivery, rounded to the nearest 15 seconds (plan, section 3). */
export function roundClockSeconds(deliveries: number): number {
  const { perDelivery, roundTo } = TUNING.clock;
  return Math.max(roundTo, Math.round((perDelivery * deliveries) / roundTo) * roundTo);
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
