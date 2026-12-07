// Scores a finished run from its stored event log (L20). Runs on the server, in the
// score-run Edge Function (supabase/functions/score-run), so a player cannot edit their
// score. Pure: the same events always give the same score.
//
// `npm run build:score` bundles this file and Celestine's model into
// supabase/functions/_shared/score.js. CI checks the bundle is up to date.
import { options } from '../content/options';
import { buildContext, MODEL_VERSION, scoreRun } from '../model';
import type { DecisionRecord, Infraction, InfractionKind, RunLog, Score } from '../model';

export { MODEL_VERSION };

/** A row of public.run_events, as the database returns it. */
export interface EventRow {
  kind: 'decision' | 'infraction';
  at_s: number | string;
  seat_key: string;
  payload: Record<string, unknown>;
}

/** The run fields the score needs, from public.runs. */
export interface RunRow {
  option_id: string;
  model_version: string;
  clock_allowed_s: number | null;
  clock_used_s: number | null;
}

/** A row for public.scores, rounded to fit its columns. */
export interface ScoreRow {
  model_version: string;
  rdi: number;
  par: number;
  par_share: number;
  profit_index: number;
  planet_index: number;
  gap: number;
  score: Score;
}

const KINDS = new Set<string>(['grass', 'collision', 'horn', 'speeding']);

/** Rebuilds the RunLog from the event log, in the order the events were stored. */
export function eventsToLog(run: RunRow, events: readonly EventRow[]): RunLog {
  const decisions: DecisionRecord[] = [];
  const infractions: Infraction[] = [];
  for (const e of events) {
    const p = e.payload ?? {};
    if (e.kind === 'decision') {
      const d: DecisionRecord = {
        rel: String(p.rel),
        decider: String(p.decider ?? e.seat_key),
        showedUp: p.showedUp === true,
      };
      if (typeof p.share === 'number') d.share = p.share;
      if (typeof p.seconds === 'number') d.seconds = p.seconds;
      if (p.faded === true) d.faded = true;
      decisions.push(d);
    } else if (e.kind === 'infraction' && KINDS.has(String(p.kind))) {
      infractions.push({ kind: p.kind as InfractionKind, at: Number(e.at_s) });
    }
  }
  const log: RunLog = { optionId: run.option_id, decisions, infractions };
  if (run.clock_allowed_s && run.clock_used_s !== null) {
    log.clock = { allowedS: run.clock_allowed_s, usedS: run.clock_used_s };
  }
  return log;
}

export type ScoreOutcome =
  | { ok: true; row: ScoreRow }
  | { ok: false; reason: 'unknown-town' | 'old-model'; message: string };

const round = (x: number, places: number) => Number(x.toFixed(places));
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Scores a run. Refuses a run started under another model version. */
export function scoreEvents(run: RunRow, events: readonly EventRow[]): ScoreOutcome {
  if (run.model_version !== MODEL_VERSION) {
    return {
      ok: false,
      reason: 'old-model',
      message: `This run used ${run.model_version}; the server scores with ${MODEL_VERSION}.`,
    };
  }
  const option = options.find((o) => o.id === run.option_id);
  if (!option) {
    return { ok: false, reason: 'unknown-town', message: `Unknown town ${run.option_id}.` };
  }
  const score = scoreRun(buildContext(option), eventsToLog(run, events));
  return {
    ok: true,
    row: {
      model_version: score.modelVersion,
      rdi: round(clamp(score.rdi, 0, 100), 3),
      par: round(clamp(score.par, 0, 100), 3),
      par_share: round(clamp(score.parShare, 0, 1), 4),
      profit_index: round(clamp(score.profitIndex, 0, 1), 4),
      planet_index: round(clamp(score.planetIndex, 0, 1), 4),
      gap: round(clamp(score.gap, -1, 1), 4),
      score,
    },
  };
}
