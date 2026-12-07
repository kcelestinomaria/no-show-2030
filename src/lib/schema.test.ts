// The database lists each town's seats so it can create them and enforce the cap.
// This keeps that list in step with the game's own rule, seatsOf() in src/model/bots.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { options } from '../content/options';
import { buildContext, MODEL_VERSION } from '../model';
import { seatsOf } from '../model/bots';

const dir = join(import.meta.dirname, '../../supabase/migrations');
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(dir, f), 'utf8'))
  .join('\n');

const rows = [...sql.matchAll(/\(\s*'([a-z-]+)',\s*array\[([^\]]*)\],\s*(\d+)\s*\)/g)].map(
  ([, id, seats, deliveries]) => ({
    id,
    seats: [...seats.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]),
    deliveries: Number(deliveries),
  }),
);

describe('the database schema', () => {
  it('lists every town once', () => {
    expect(rows.map((r) => r.id).sort()).toEqual(options.map((o) => o.id).sort());
  });

  it.each(options.map((o) => [o.id, o] as const))(
    'has the same seats and deliveries as the game for %s',
    (id, option) => {
      const ctx = buildContext(option);
      expect(rows.find((r) => r.id === id)).toEqual({
        id,
        seats: seatsOf(ctx),
        deliveries: ctx.relations.length,
      });
    },
  );

  it('knows the current model version', () => {
    expect(sql).toContain(`'${MODEL_VERSION}'`);
  });
});
