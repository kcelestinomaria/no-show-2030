/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase API URL. Local: http://127.0.0.1:54321. See .env.example. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase publishable (anon) key. Safe in the browser; row-level security protects the data. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
