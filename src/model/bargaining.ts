import type { ParamValues } from './types';

// Step 1 of the model: negotiation. Asymmetric Nash bargaining (Nash 1950): the fair split gives
// each side its fallback, then divides what is left by bargaining power.

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Scania's fair share s* = dS + alpha * (1 - dS - dP). */
export function fairShare(p: ParamValues, alpha = p.alpha): number {
  return clamp(p.dScania + alpha * (1 - p.dScania - p.dPartner));
}

/** Offer minus fair share. Positive means Scania asked for more than its fair share. */
export function gap(share: number, p: ParamValues, alpha = p.alpha): number {
  return share - fairShare(p, alpha);
}

/** The least the partner will take: its fallback, plus more when it trusts Scania less. */
export function partnerMinimum(trust: number, p: ParamValues): number {
  return clamp(p.dPartner + p.distrustMarkup * (1 - trust));
}

/** Chance the partner says yes: logistic in how far its take is above its minimum. */
export function acceptChance(share: number, trust: number, p: ParamValues): number {
  const surplusToPartner = 1 - share - partnerMinimum(trust, p);
  return 1 / (1 + Math.exp(-p.steepness * surplusToPartner));
}
