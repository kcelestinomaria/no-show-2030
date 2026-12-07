import type { SupabaseClient } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminApp, Dashboard } from './AdminApp';

const rows: Record<string, unknown[]> = {
  insights_by_company: [
    { seat: 'freight-customers', decisions: 2, no_shows: 1, no_show_rate: 0.5, average_share: 0.7 },
  ],
  insights_by_relationship: [],
  insights_fairness: [{ share_from: 0.9, share_to: 1, offers: 1, accepted: 0, acceptance_rate: 0 }],
  insights_strategies: [
    {
      town: 'better-freight-utilisation',
      runs: 1,
      finished: 1,
      scored: 0,
      average_par_share: null,
      best_par_share: null,
    },
  ],
};

const client = (error?: string) =>
  ({
    rpc: async (fn: string) =>
      error ? { data: null, error: { message: error } } : { data: rows[fn], error: null },
  }) as unknown as SupabaseClient;

describe('the insights dashboard', () => {
  it('shows each table, with rates as percentages', async () => {
    render(<Dashboard client={client()} onSignOut={() => {}} />);
    expect(await screen.findByText('No-show rate by company, worst first')).toBeInTheDocument();
    expect(screen.getByText('freight-customers')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('90%–100%')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download every decision (CSV)' })).toBeEnabled();
  });

  it('tells a non-admin they are not one', async () => {
    render(<Dashboard client={client('not-admin')} onSignOut={() => {}} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('not an admin');
  });

  it('shows nothing without a backend', () => {
    render(<AdminApp client={null} />);
    expect(screen.getByText(/backend is not set up/)).toBeInTheDocument();
  });
});
