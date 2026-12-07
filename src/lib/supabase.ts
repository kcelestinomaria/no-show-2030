// The one Supabase client for the app. The games still run without a backend, so a
// missing configuration is not an error: callers get null and stay offline.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  key: string;
}

/** Reads the configuration, or returns null when either value is missing or blank. */
export function readSupabaseConfig(
  env: Partial<ImportMetaEnv> = import.meta.env,
): SupabaseConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    new URL(url);
  } catch {
    throw new Error(`VITE_SUPABASE_URL is not a valid URL: "${url}". See .env.example.`);
  }
  return { url, key };
}

let client: SupabaseClient | null | undefined;

/** The shared client, created on first use. Null when the backend is not configured. */
export function getSupabase(): SupabaseClient | null {
  if (client === undefined) {
    const config = readSupabaseConfig();
    client = config ? createClient(config.url, config.key) : null;
  }
  return client;
}
