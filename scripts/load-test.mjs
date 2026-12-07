// L23: a 30-player load test against a Supabase project.
//
//   node --env-file=.env.local scripts/load-test.mjs [players=30]
//
// What it does, as a real session would:
//   1. every player signs in as a guest at the same moment,
//   2. hosts open rooms, one per town in turn, until there are seats for everyone,
//   3. everyone grabs a seat at once, with two players racing for every seat,
//   4. each host starts; each seated player logs a decision; hosts log fines,
//   5. hosts end their rooms and ask the server for the score.
// It reports how long each step took (median and slowest) and checks the rules held:
// no seat with two players, no player in two seats, every room scored.
//
// It cleans up after itself: every test player deletes their own data at the end.
// It uses only the publishable key, like a browser. Guest sign-ins count towards the
// hourly limit for your IP address (150 per hour on our projects).
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!URL_ || !KEY) {
  console.error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example).');
  process.exit(1);
}
const N = Number(process.argv[2] ?? 30);
const TOWNS = [
  'circular-vehicle-lifecycle',
  'multimodal-logistics',
  'flexible-freight-demand',
  'better-freight-utilisation',
];

const timings = {};
async function timed(step, fn) {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    (timings[step] ??= []).push(performance.now() - start);
  }
}
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
};

const players = Array.from({ length: N }, (_, i) => ({
  name: `Load Test ${String(i + 1).padStart(2, '0')}`,
  db: createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } }),
}));

let failed = false;
const rooms = [];
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failed = true;
};

try {
  // 1. Sign in.
  await Promise.all(
    players.map((p) =>
      timed('sign in', async () => {
        const data = must(
          await p.db.auth.signInAnonymously({ options: { data: { nickname: p.name } } }),
          'sign in',
        );
        p.id = data.user.id;
      }),
    ),
  );
  check(
    players.every((p) => p.id),
    `${N} guests signed in`,
  );

  // 2. Open rooms until there are enough seats.
  let seats = 0;
  for (let i = 0; seats < N; i++) {
    const host = players[i];
    const town = TOWNS[i % TOWNS.length];
    const room = await timed('create room', async () =>
      must(await host.db.rpc('create_room', { town }), 'create room'),
    );
    const list = must(
      await host.db.from('seats').select('seat_key').eq('room_id', room.id).order('position'),
      'seats',
    );
    rooms.push({ ...room, host, seats: list.map((s) => s.seat_key) });
    seats += list.length;
  }
  console.log(`     ${rooms.length} rooms, ${seats} seats`);

  // 3. Everyone grabs a seat at once: player k and player k+1 both go for seat k/2.
  const allSeats = rooms.flatMap((r) => r.seats.map((seat) => ({ room: r, seat })));
  const results = await Promise.all(
    players.map((p, k) => {
      const target = allSeats[Math.floor(k / 2) % allSeats.length];
      return timed('claim seat', async () => {
        const { error } = await p.db.rpc('claim_seat', {
          room_id: target.room.id,
          seat: target.seat,
        });
        return error ? error.message : 'ok';
      });
    }),
  );
  const outcomes = results.reduce((m, r) => ((m[r] = (m[r] ?? 0) + 1), m), {});
  console.log('     seat claims:', JSON.stringify(outcomes));
  check(
    Object.keys(outcomes).every((k) => k === 'ok' || k === 'seat-taken'),
    'every claim either got the seat or was told it was taken',
  );

  // Losers take any free seat, one at a time per room, as people would.
  for (const [k, p] of players.entries()) {
    if (results[k] === 'ok') continue;
    for (const { room, seat } of allSeats) {
      const { error } = await p.db.rpc('claim_seat', { room_id: room.id, seat });
      if (!error) break;
    }
  }

  const seated = must(
    await players[0].db
      .from('seats')
      .select('room_id, seat_key, user_id')
      .in(
        'room_id',
        rooms.map((r) => r.id),
      )
      .not('user_id', 'is', null),
    'read seats',
  );
  check(new Set(seated.map((s) => s.user_id)).size === seated.length, 'no player holds two seats');
  check(seated.length === Math.min(N, seats), `${seated.length} of ${N} players seated`);

  // 4. Start, and log a decision per seated player plus a few fines.
  for (const room of rooms) {
    const run = await timed('start room', async () =>
      must(
        await room.host.db.rpc('start_room', { room_id: room.id, clock_allowed_s: 300 }),
        'start',
      ),
    );
    room.runId = run.id;
  }
  const byId = new Map(players.map((p) => [p.id, p]));
  await Promise.all(
    seated.map((s, i) =>
      timed('log decision', async () => {
        const room = rooms.find((r) => r.id === s.room_id);
        must(
          await byId
            .get(s.user_id)
            .db.from('run_events')
            .insert({
              run_id: room.runId,
              kind: 'decision',
              at_s: 10 + i,
              seat_key: s.seat_key,
              payload: {
                rel: `load-${s.seat_key}`,
                decider: s.seat_key,
                showedUp: i % 4 !== 0,
                share: 0.5,
              },
            }),
          'log decision',
        );
      }),
    ),
  );
  await Promise.all(
    rooms.map((room) =>
      timed('log fine', async () => {
        const scania = seated.find((s) => s.room_id === room.id && s.seat_key === 'scania');
        const driver = scania ? byId.get(scania.user_id) : room.host;
        must(
          await driver.db.from('run_events').insert({
            run_id: room.runId,
            kind: 'infraction',
            at_s: 5,
            seat_key: 'scania',
            payload: { kind: 'horn' },
          }),
          'log fine',
        );
      }),
    ),
  );

  // 5. End and score.
  await Promise.all(
    rooms.map((room) =>
      timed('end and score', async () => {
        must(await room.host.db.rpc('end_room', { room_id: room.id, clock_used_s: 200 }), 'end');
        const { data, error } = await room.host.db.functions.invoke('score-run', {
          body: { runId: room.runId },
        });
        room.scored = !error && data?.run_id === room.runId;
      }),
    ),
  );
  check(
    rooms.every((r) => r.scored),
    'every room was scored on the server',
  );
} catch (error) {
  check(false, String(error));
} finally {
  // Clean up: every test player deletes their own data (rooms, seats, names, reasons).
  await Promise.all(
    players
      .filter((p) => p.id)
      .map((p) => timed('delete my data', () => p.db.rpc('delete_my_data'))),
  );
  console.log('     test players deleted');
  // Runs and scores are kept for research even when players delete their data, so the
  // test's runs need removing by someone with database access:
  const runIds = rooms.map((r) => r.runId).filter(Boolean);
  if (runIds.length) {
    console.log('     to remove the test runs, run in the SQL editor:');
    console.log(`     delete from public.runs where id in ('${runIds.join("', '")}');`);
  }
}

console.log('\nstep              median    slowest   calls');
for (const [step, ms] of Object.entries(timings)) {
  const sorted = [...ms].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  console.log(
    `${step.padEnd(16)} ${median.toFixed(0).padStart(6)} ms ${sorted.at(-1).toFixed(0).padStart(6)} ms ${String(ms.length).padStart(6)}`,
  );
}
process.exit(failed ? 1 : 0);
