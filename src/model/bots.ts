import { systemNodes } from '../content/actors';
import { acceptChance, fairShare, gap } from './bargaining';
import { DEFAULTS } from './params';
import { ability, benevolence, integrity, trust as meanTrust } from './trust';
import type { Context, DecisionRecord, ParamValues, Relation } from './types';

// C20: empty seats are played by bots. A bot uses the same rule as the bargaining step, so a
// bot and a person facing the same offer are comparable. Each seat also has a secret objective
// and a private payoff, so what is good for one seat is not always good for the room.

export type Objective = 'profit' | 'planet' | 'stability';

/** What a seat secretly cares about most, by the kind of company it is. */
export function objectiveFor(actorId: string): Objective {
  const node = systemNodes.find((n) => n.id === actorId);
  if (node?.kind !== 'actor') return 'stability';
  switch (node.category) {
    case 'energy':
    case 'public':
      return 'planet';
    case 'finance':
    case 'customer':
    case 'manufacturer':
      return 'profit';
    default:
      return 'stability';
  }
}

export interface Offer {
  rel: string;
  /** Scania's share, 0 to 1. */
  share: number;
}

export interface BotAnswer {
  showUp: boolean;
  /** A counter-offer, when the bot would come back at a fairer share instead of refusing. */
  counter?: number;
}

/**
 * A bot says yes when the chance is at least 50%. When the offer is greedy but not insulting
 * it counters at the fair share, once. `trust` is how much it trusts Scania so far (0 to 1).
 */
export function botAnswer(offer: Offer, trust: number, p: ParamValues = DEFAULTS): BotAnswer {
  const chance = acceptChance(offer.share, trust, p);
  if (chance >= 0.5) return { showUp: true };
  const fair = fairShare(p);
  return acceptChance(fair, trust, p) >= 0.5 ? { showUp: false, counter: fair } : { showUp: false };
}

/** What the seat earns from its own deals: its share, weighted by what it secretly cares about. */
export function privatePayoff(
  actorId: string,
  relations: readonly Relation[],
  answers: ReadonlyMap<string, { showedUp: boolean; share: number; lasts: number }>,
): number {
  const goal = objectiveFor(actorId);
  let total = 0;
  for (const r of relations) {
    if (r.decider !== actorId) continue;
    const a = answers.get(r.id);
    if (!a?.showedUp) continue;
    const mine = 1 - a.share;
    const weight =
      goal === 'profit' ? r.value : goal === 'planet' ? r.avoided : 0.5 * (r.value + r.avoided);
    total += mine * weight * (goal === 'stability' ? 0.5 + 0.5 * a.lasts : a.lasts);
  }
  return total;
}

/** The seats in a town: Scania, and every company that decides at least once. */
export function seatsOf(ctx: Context): string[] {
  return [
    'scania',
    ...new Set(ctx.relations.map((r) => r.decider).filter((id) => id !== 'scania')),
  ];
}

/**
 * How much a bot trusts Scania so far: the average trust from the deals already made (fair
 * offers, quick answers, old partners kept). Before any deal it is the starting trust.
 */
export function trustAfter(history: readonly DecisionRecord[], p: ParamValues = DEFAULTS): number {
  const priced = history.filter((d) => d.showedUp);
  if (priced.length === 0) return p.trustStart;
  const sum = priced.reduce(
    (n, d) =>
      n +
      meanTrust(
        ability(d.seconds, p),
        benevolence(gap(d.share ?? p.plainShare, p), p),
        integrity(d.faded === true, p),
      ),
    0,
  );
  return sum / priced.length;
}
