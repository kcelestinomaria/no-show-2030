import { describe, expect, it } from 'vitest';
import { readSupabaseConfig } from './supabase';

describe('readSupabaseConfig', () => {
  const url = 'http://127.0.0.1:54321';

  it('returns the URL and key when both are set', () => {
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: ` ${url} `, VITE_SUPABASE_PUBLISHABLE_KEY: 'key' }),
    ).toEqual({ url, key: 'key' });
  });

  it.each([
    ['nothing set', {}],
    ['no key', { VITE_SUPABASE_URL: url }],
    ['no URL', { VITE_SUPABASE_PUBLISHABLE_KEY: 'key' }],
    ['blank values', { VITE_SUPABASE_URL: ' ', VITE_SUPABASE_PUBLISHABLE_KEY: '' }],
  ])('returns null when there is %s, so the game stays offline', (_, env) => {
    expect(readSupabaseConfig(env)).toBeNull();
  });

  it('rejects a URL that is not a URL', () => {
    expect(() =>
      readSupabaseConfig({ VITE_SUPABASE_URL: '127.0.0.1', VITE_SUPABASE_PUBLISHABLE_KEY: 'key' }),
    ).toThrow('not a valid URL');
  });
});
