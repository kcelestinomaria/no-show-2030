// L20: scores a finished run on the server, so a player cannot edit their score.
//
// POST { "runId": "<uuid>" } with the player's session (supabase.functions.invoke does
// this). Any signed-in player may ask: the score only depends on the stored log, so
// asking twice gives the same answer. The score is saved once per run.
//
// Runs on Supabase Edge Functions (Deno). The scoring code is Celestine's model,
// bundled into ../_shared/score.js by `npm run build:score`.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { scoreEvents } from '../_shared/score.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  // The server reads the log and writes the score with its own key.
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Who is asking? Only signed-in players (guests included) may trigger scoring.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
  const { data: who } = await db.auth.getUser(token);
  if (!who.user) return reply(401, { error: 'signed-out' });

  let runId: unknown;
  try {
    ({ runId } = await req.json());
  } catch {
    return reply(400, { error: 'bad-request' });
  }
  if (typeof runId !== 'string' || !UUID.test(runId)) return reply(400, { error: 'bad-request' });

  const { data: saved } = await db.from('scores').select('*').eq('run_id', runId).maybeSingle();
  if (saved) return reply(200, saved);

  const { data: run, error: runError } = await db
    .from('runs')
    .select('id, option_id, model_version, clock_allowed_s, clock_used_s, finished_at')
    .eq('id', runId)
    .maybeSingle();
  if (runError) return reply(500, { error: 'failed' });
  if (!run) return reply(404, { error: 'not-found' });
  if (!run.finished_at) return reply(409, { error: 'not-finished' });

  const { data: events, error: eventsError } = await db
    .from('run_events')
    .select('kind, at_s, seat_key, payload')
    .eq('run_id', runId)
    .order('id');
  if (eventsError) return reply(500, { error: 'failed' });

  const outcome = scoreEvents(run, events ?? []);
  if (!outcome.ok) return reply(422, { error: outcome.reason, detail: outcome.message });

  // Two requests at once: the first insert wins and both return the saved row.
  const { error: insertError } = await db.from('scores').insert({ run_id: runId, ...outcome.row });
  if (insertError && insertError.code !== '23505') return reply(500, { error: 'failed' });
  const { data: row } = await db.from('scores').select('*').eq('run_id', runId).single();
  return reply(200, row);
});
