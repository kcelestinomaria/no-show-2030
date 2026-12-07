// The insights dashboard's data (L22). Admins only: the database refuses anyone else.
import type { SupabaseClient } from '@supabase/supabase-js';

export interface CompanyRow {
  seat: string;
  decisions: number;
  no_shows: number;
  no_show_rate: number;
  average_share: number | null;
}

export interface RelationshipRow {
  town: string;
  rel: string;
  seat: string;
  decisions: number;
  no_shows: number;
  no_show_rate: number;
  faded: number;
}

export interface FairnessRow {
  share_from: number;
  share_to: number;
  offers: number;
  accepted: number;
  acceptance_rate: number;
}

export interface StrategyRow {
  town: string;
  runs: number;
  finished: number;
  scored: number;
  average_par_share: number | null;
  best_par_share: number | null;
}

export interface Insights {
  companies: CompanyRow[];
  relationships: RelationshipRow[];
  fairness: FairnessRow[];
  strategies: StrategyRow[];
}

export class NotAdminError extends Error {
  constructor() {
    super('This account is not an admin.');
    this.name = 'NotAdminError';
  }
}

/** Postgres numbers arrive as strings; make them numbers again. */
function numbers<T>(rows: Record<string, unknown>[]): T[] {
  return rows.map(
    (row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          typeof v === 'string' &&
          v !== '' &&
          !Number.isNaN(Number(v)) &&
          k !== 'rel' &&
          k !== 'seat' &&
          k !== 'town'
            ? Number(v)
            : v,
        ]),
      ) as T,
  );
}

async function call<T>(client: SupabaseClient, fn: string): Promise<T[]> {
  const { data, error } = await client.rpc(fn);
  if (error) throw error.message === 'not-admin' ? new NotAdminError() : new Error(error.message);
  return numbers<T>((data ?? []) as Record<string, unknown>[]);
}

export async function loadInsights(client: SupabaseClient): Promise<Insights> {
  const [companies, relationships, fairness, strategies] = await Promise.all([
    call<CompanyRow>(client, 'insights_by_company'),
    call<RelationshipRow>(client, 'insights_by_relationship'),
    call<FairnessRow>(client, 'insights_fairness'),
    call<StrategyRow>(client, 'insights_strategies'),
  ]);
  return { companies, relationships, fairness, strategies };
}

/** Every decision, one row each, for the CSV export. */
export async function exportDecisions(client: SupabaseClient): Promise<Record<string, unknown>[]> {
  return call<Record<string, unknown>>(client, 'insights_decisions');
}

/**
 * Rows to CSV. Quotes every cell that needs it, and defuses cells a spreadsheet would
 * run as a formula (players type the "why" text, so it is not trusted).
 */
export function toCsv(rows: readonly Record<string, unknown>[]): string {
  if (rows.length === 0) return '';
  const columns = Object.keys(rows[0]);
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n\r']/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(','), ...rows.map((row) => columns.map((c) => cell(row[c])).join(','))]
    .join('\r\n')
    .concat('\r\n');
}

/** Asks Supabase to email an admin a sign-in link. Only existing accounts get one. */
export async function sendAdminLink(client: SupabaseClient, email: string): Promise<boolean> {
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/admin/` },
  });
  return !error;
}
