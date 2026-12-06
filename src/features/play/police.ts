import type { Infraction } from '../../model/types';

// C21: conduct and police. Pure rules, no canvas and no React. The engine feeds one Frame per
// tick, and this says which infractions happened and what the patrol car is doing. The score
// only sees the infractions (model/conduct.ts caps their total effect at 10%).

export interface Frame {
  /** Seconds since the round started. */
  t: number;
  /** Seconds since the last frame. */
  dt: number;
  onRoad: boolean;
  /** World units per second. */
  speed: number;
  /** The truck hit a car or an obstacle in this frame. */
  collided: boolean;
  /** The horn was pressed in this frame. */
  honked: boolean;
  /** Speed limit here, if there is one. Leave out and nobody is fined for speeding. */
  limit?: number;
}

export type PatrolPhase = 'away' | 'chasing' | 'ticketing';

export interface Patrol {
  phase: PatrolPhase;
  /** When 'chasing': seconds until the patrol gives up waiting for the truck to stop. */
  patience: number;
}

export interface Tick {
  infractions: Infraction[];
  patrol: Patrol;
  /** True in the frame the patrol writes a ticket. */
  ticket: boolean;
}

export const RULES = {
  /** One grass infraction for each this many seconds of driving off the road. */
  grassEvery: 2,
  /** A collision counts at most this often. */
  collisionCooldown: 1.5,
  /** More than this many honks inside the window is spamming. */
  hornLimit: 3,
  hornWindow: 4,
  /** Over the frame's limit for `speedingFor` seconds, on the road, is speeding. */
  speedingFor: 2,
  /** The patrol comes after this many infractions inside `patrolWindow` seconds. */
  patrolAfter: 2,
  patrolWindow: 20,
  /** The truck must be slower than this for `stopFor` seconds to be ticketed and let go. */
  stopSpeed: 25,
  stopFor: 2,
  /** If the truck does not stop in this long, the patrol counts it as one more infraction. */
  chasePatience: 8,
} as const;

export interface Police {
  step(frame: Frame): Tick;
  /** Everything counted so far, for the run log. */
  infractions(): Infraction[];
}

export function createPolice(): Police {
  const all: Infraction[] = [];
  let grassFor = 0;
  let sinceCollision = Infinity;
  let honks: number[] = [];
  let speedingFor = 0;
  let sinceSpeeding = Infinity;
  let patrol: Patrol = { phase: 'away', patience: 0 };
  let stoppedFor = 0;
  /** When the infractions that still count towards a patrol happened. A ticket clears these. */
  let recent: number[] = [];

  return {
    infractions: () => [...all],
    step(f) {
      const fresh: Infraction[] = [];
      const add = (kind: Infraction['kind']) => {
        const i = { kind, at: f.t };
        fresh.push(i);
        all.push(i);
        recent.push(f.t);
      };

      // Off the road. Only while moving: a parked truck is not tearing up the grass.
      if (f.onRoad || f.speed < RULES.stopSpeed) grassFor = 0;
      else {
        grassFor += f.dt;
        if (grassFor >= RULES.grassEvery) {
          grassFor -= RULES.grassEvery;
          add('grass');
        }
      }

      // Collisions
      sinceCollision += f.dt;
      if (f.collided && sinceCollision >= RULES.collisionCooldown) {
        sinceCollision = 0;
        add('collision');
      }

      // Horn spam
      if (f.honked) honks.push(f.t);
      honks = honks.filter((h) => f.t - h <= RULES.hornWindow);
      if (honks.length > RULES.hornLimit) {
        honks = [];
        add('horn');
      }

      // Speeding, on the road only (the grass already slows you down)
      sinceSpeeding += f.dt;
      if (f.onRoad && f.limit !== undefined && f.speed > f.limit) speedingFor += f.dt;
      else speedingFor = 0;
      if (speedingFor >= RULES.speedingFor && sinceSpeeding >= RULES.speedingFor) {
        sinceSpeeding = 0;
        speedingFor = 0;
        add('speeding');
      }

      // The patrol car
      let ticket = false;
      if (patrol.phase === 'away') {
        recent = recent.filter((at) => f.t - at <= RULES.patrolWindow);
        if (recent.length >= RULES.patrolAfter) {
          patrol = { phase: 'chasing', patience: RULES.chasePatience };
          stoppedFor = 0;
        }
      } else {
        if (f.speed < RULES.stopSpeed) stoppedFor += f.dt;
        else stoppedFor = 0;
        if (stoppedFor >= RULES.stopFor) {
          // Ticketed. The patrol goes away, and the recent record is cleared so it does not
          // come straight back for the same thing.
          ticket = true;
          patrol = { phase: 'away', patience: 0 };
          honks = [];
          stoppedFor = 0;
          recent = [];
        } else {
          patrol = { phase: 'chasing', patience: patrol.patience - f.dt };
          if (patrol.patience <= 0) {
            // Did not stop: counts once more, and the patrol keeps chasing.
            add('speeding');
            patrol = { phase: 'chasing', patience: RULES.chasePatience };
          }
        }
      }

      return { infractions: fresh, patrol, ticket };
    },
  };
}
