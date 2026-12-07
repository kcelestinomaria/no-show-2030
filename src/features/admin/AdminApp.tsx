// The insights dashboard (L22), at /admin/. Admins sign in with an email link; guests
// and players see nothing here. See docs/privacy.md for what the data is.
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button, Card } from '../../ui';
import {
  exportDecisions,
  loadInsights,
  NotAdminError,
  sendAdminLink,
  toCsv,
  type Insights,
} from '../../lib/insights';
import { getSupabase } from '../../lib/supabase';
import { usePlayer } from '../../lib/usePlayer';
import styles from './Admin.module.css';

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}%`);

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={head.length}>No games yet.</td>
            </tr>
          ) : (
            rows.map((cells, i) => (
              <tr key={i}>
                {cells.map((c, j) => (
                  <td key={j}>{c}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function EmailSignIn({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const id = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSent('sending');
    setSent((await sendAdminLink(client, email)) ? 'sent' : 'failed');
  }

  if (sent === 'sent') {
    return <p>Check your email for a sign-in link. It opens this page.</p>;
  }
  return (
    <form className={styles.signIn} onSubmit={submit}>
      <label htmlFor={id}>Admin email</label>
      <input
        id={id}
        type="email"
        required
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <Button type="submit" variant="primary" disabled={sent === 'sending'}>
        Send me a sign-in link
      </Button>
      {sent === 'failed' && (
        <p role="alert" className={styles.error}>
          Could not send a link. Only admin accounts can sign in here.
        </p>
      )}
    </form>
  );
}

export function Dashboard({
  client,
  onSignOut,
}: {
  client: SupabaseClient;
  onSignOut: () => void;
}) {
  const [data, setData] = useState<Insights | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadInsights(client).then(
      (insights) => live && setData(insights),
      (error: unknown) =>
        live &&
        setProblem(
          error instanceof NotAdminError
            ? 'This account is not an admin. Ask the team to make it one.'
            : 'Could not load the insights. Check the connection and reload.',
        ),
    );
    return () => {
      live = false;
    };
  }, [client]);

  async function exportCsv() {
    const rows = await exportDecisions(client);
    download(`no-show-decisions-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(rows));
  }

  if (problem) {
    return (
      <>
        <p role="alert">{problem}</p>
        <Button onClick={onSignOut}>Sign out</Button>
      </>
    );
  }
  if (!data) return <p aria-live="polite">Loading the insights…</p>;

  return (
    <>
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => void exportCsv()}>
          Download every decision (CSV)
        </Button>
        <Button variant="ghost" onClick={onSignOut}>
          Sign out
        </Button>
      </div>

      <Card as="section" aria-label="Strategies">
        <Table
          caption="Which strategies rooms pick, and how close they get to par"
          head={['Town', 'Games', 'Finished', 'Scored', 'Average of par', 'Best of par']}
          rows={data.strategies.map((s) => [
            s.town,
            s.runs,
            s.finished,
            s.scored,
            pct(s.average_par_share),
            pct(s.best_par_share),
          ])}
        />
      </Card>

      <Card as="section" aria-label="Companies">
        <Table
          caption="No-show rate by company, worst first"
          head={['Company', 'Decisions', 'No-shows', 'No-show rate', 'Average share offered']}
          rows={data.companies.map((c) => [
            c.seat,
            c.decisions,
            c.no_shows,
            pct(c.no_show_rate),
            pct(c.average_share),
          ])}
        />
      </Card>

      <Card as="section" aria-label="Fairness">
        <Table
          caption="Fairness against acceptance: offers by the share Scania keeps"
          head={['Scania keeps', 'Offers', 'Accepted', 'Acceptance rate']}
          rows={data.fairness.map((f) => [
            `${pct(f.share_from)}–${pct(f.share_to)}`,
            f.offers,
            f.accepted,
            pct(f.acceptance_rate),
          ])}
        />
      </Card>

      <Card as="section" aria-label="Relationships">
        <Table
          caption="No-show rate by relationship, worst first"
          head={['Town', 'Relationship', 'Company', 'Decisions', 'No-show rate', 'Old link faded']}
          rows={data.relationships.map((r) => [
            r.town,
            r.rel,
            r.seat,
            r.decisions,
            pct(r.no_show_rate),
            r.faded,
          ])}
        />
      </Card>
    </>
  );
}

export function AdminApp({ client = getSupabase() }: { client?: SupabaseClient | null }) {
  const account = usePlayer(client);
  const { state } = account;

  let body: ReactNode;
  if (!client || state.status === 'offline') {
    body = <p>The backend is not set up here, so there is nothing to show.</p>;
  } else if (state.status === 'loading') {
    body = <p aria-live="polite">Checking who you are…</p>;
  } else if (state.status === 'signed-out' || state.player.isGuest) {
    body = <EmailSignIn client={client} />;
  } else {
    body = <Dashboard client={client} onSignOut={() => void account.signOut()} />;
  }

  return (
    <main className={styles.page}>
      <h1>Insights</h1>
      <p className={styles.lead}>What rooms actually do, across every game. For admins only.</p>
      {body}
    </main>
  );
}
