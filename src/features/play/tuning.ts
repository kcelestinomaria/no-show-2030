import { DEFAULTS } from '../../model';

// Every number a playtest might want to change, in one place (N24). Distances are world units
// (the town is about 3000 wide), times are seconds, speeds are units per second.

export const TUNING = {
  clock: {
    /** Round clock: this many seconds per delivery... */
    perDelivery: 25,
    /** ...rounded to the nearest this many seconds. */
    roundTo: 15,
    /** The round clock stops while a company decides, but only for this long. */
    shotClockS: DEFAULTS.shotClockS,
    /** "Last call" sound and faster music when this much time is left. */
    lastCallS: 30,
  },
  road: {
    /** Half the width of the asphalt. Two lanes fit inside. */
    asphaltHalf: 62,
    /** Lane centre, measured from the middle of the road. */
    lane: 30,
    /** A car that pulls aside moves this much further out, onto the shoulder. */
    shoulder: 44,
    /** How far past the asphalt still counts as "on the road" for the truck. */
    slack: 14,
  },
  truck: {
    /** Top speed on the grass, as a share of top speed on the road. */
    grassSpeed: 0.45,
  },
  traffic: {
    /** Cars per drivable road at the busiest time. */
    perRoad: 1.6,
    /** Share of the busiest traffic at the quietest time. */
    quiet: 0.35,
    /** Seconds from quiet to busy and back again. */
    rushPeriodS: 80,
    /** At most one new car this often. */
    spawnEveryS: 0.6,
    /** Desired speeds are drawn between these. */
    speedMin: 120,
    speedMax: 190,
    /** Intelligent Driver Model (Treiber et al. 2000). */
    accel: 140,
    brake: 220,
    /** Bumper-to-bumper gap when stopped. */
    minGap: 26,
    /** Time headway: seconds behind the car in front. */
    headwayS: 0.9,
    carLength: 50,
  },
  honk: {
    /** Cars this far ahead of the truck hear it... */
    range: 480,
    /** ...if they are within this distance of the truck's path. */
    halfWidth: 120,
    /** Courtesy delay before a car reacts. */
    delayS: 0.35,
    /** How long a car stays aside before it drives on. */
    asideS: 2.6,
  },
} as const;
