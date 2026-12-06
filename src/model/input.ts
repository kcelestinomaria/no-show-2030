import type { Context, DecisionRecord, Infraction, RunLog } from './types';

// The score must not be fooled by a bad log: a client can send anything, and a leaderboard is
// only as honest as its input. This cleans a log and says what it changed. Rules:
//  - a decision for an unknown relationship is ignored
//  - if a relationship is answered twice, the FIRST answer counts (an answer cannot be changed)
//  - a share outside 0 to 1, or not a number, is dropped (the model then uses the plain share)
//  - a negative or non-finite answer time is dropped
//  - an unknown infraction kind is ignored
//  - the decider is always taken from the town, never from the log

const KINDS = new Set(['grass', 'collision', 'horn', 'speeding']);
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export interface Cleaned {
  log: RunLog;
  warnings: string[];
}

export function cleanLog(ctx: Context, raw: RunLog): Cleaned {
  const warnings: string[] = [];
  const byRel = new Map(ctx.relations.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const decisions: DecisionRecord[] = [];

  if (raw.optionId !== ctx.optionId) {
    warnings.push(`Log is for "${raw.optionId}" but the town is "${ctx.optionId}".`);
  }

  for (const d of raw.decisions ?? []) {
    const rel = byRel.get(d.rel);
    if (!rel) {
      warnings.push(`Ignored an answer for an unknown relationship (${String(d.rel)}).`);
      continue;
    }
    if (seen.has(d.rel)) {
      warnings.push(`Ignored a second answer for ${d.rel}.`);
      continue;
    }
    seen.add(d.rel);

    const clean: DecisionRecord = {
      rel: d.rel,
      decider: rel.decider,
      showedUp: d.showedUp === true,
    };
    if (d.decider !== rel.decider) warnings.push(`Decider for ${d.rel} was set from the town.`);
    if (d.share !== undefined) {
      if (finite(d.share) && d.share >= 0 && d.share <= 1) clean.share = d.share;
      else warnings.push(`Dropped an invalid share for ${d.rel}.`);
    }
    if (d.seconds !== undefined) {
      if (finite(d.seconds) && d.seconds >= 0) clean.seconds = d.seconds;
      else warnings.push(`Dropped an invalid answer time for ${d.rel}.`);
    }
    if (d.faded === true) clean.faded = true;
    decisions.push(clean);
  }

  const infractions: Infraction[] = [];
  for (const i of raw.infractions ?? []) {
    if (KINDS.has(i?.kind) && finite(i.at)) infractions.push({ kind: i.kind, at: i.at });
    else warnings.push('Ignored an invalid infraction.');
  }

  let clock = raw.clock;
  if (
    clock &&
    !(finite(clock.allowedS) && clock.allowedS > 0 && finite(clock.usedS) && clock.usedS >= 0)
  ) {
    warnings.push('Ignored an invalid round clock.');
    clock = undefined;
  }

  return { log: { optionId: ctx.optionId, decisions, infractions, clock }, warnings };
}
