import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { loadInsights, NotAdminError, toCsv } from './insights';

describe('toCsv', () => {
  it('writes a header and quotes cells that need it', () => {
    expect(toCsv([{ seat: 'hauliers', why: 'fair, "mostly"', share: 0.5, faded: null }])).toBe(
      'seat,why,share,faded\r\nhauliers,"fair, ""mostly""",0.5,\r\n',
    );
  });

  it('defuses text a spreadsheet would run as a formula', () => {
    expect(toCsv([{ why: '=HYPERLINK("x")' }])).toBe('why\r\n"\'=HYPERLINK(""x"")"\r\n');
    expect(toCsv([{ why: '-1+2' }])).toBe('why\r\n"\'-1+2"\r\n');
  });

  it('is empty without rows', () => {
    expect(toCsv([])).toBe('');
  });
});

describe('loadInsights', () => {
  it('turns the database numbers into numbers, but not names', async () => {
    const rpc = vi.fn(async (fn: string) => ({
      data:
        fn === 'insights_by_company'
          ? [
              {
                seat: 'hauliers',
                decisions: '4',
                no_shows: '1',
                no_show_rate: '0.250',
                average_share: null,
              },
            ]
          : [],
      error: null,
    }));
    const insights = await loadInsights({ rpc } as unknown as SupabaseClient);
    expect(insights.companies).toEqual([
      { seat: 'hauliers', decisions: 4, no_shows: 1, no_show_rate: 0.25, average_share: null },
    ]);
  });

  it('says so when the account is not an admin', async () => {
    const rpc = async () => ({ data: null, error: { message: 'not-admin' } });
    await expect(loadInsights({ rpc } as unknown as SupabaseClient)).rejects.toBeInstanceOf(
      NotAdminError,
    );
  });
});
