// The username box for guest sign-in (L17). Give it the result of usePlayer() so the
// lobby and the game share one player. Renders nothing in offline mode.
import { useId, useState, type FormEvent } from 'react';
import { Button } from '../../ui';
import { NICKNAME_MAX } from '../../lib/auth';
import type { UsePlayer } from '../../lib/usePlayer';
import styles from './UsernameForm.module.css';

export interface UsernameFormProps {
  account: UsePlayer;
  /** Text on the submit button for a new player. */
  submitLabel?: string;
}

export function UsernameForm({ account, submitLabel = 'Play' }: UsernameFormProps) {
  const { state, play } = account;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputId = useId();
  const errorId = useId();

  if (state.status === 'offline') return null;
  if (state.status === 'loading') {
    return (
      <p className={styles.note} aria-live="polite">
        Checking who is playing…
      </p>
    );
  }

  if (state.status === 'ready' && !editing && !error) {
    return (
      <div className={styles.signedIn}>
        <span>
          Playing as <strong>{state.player.nickname}</strong>
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setName(state.player.nickname);
            setEditing(true);
          }}
        >
          Change
        </Button>
      </div>
    );
  }

  const renaming = state.status === 'ready';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await play(name);
    setBusy(false);
    if (result.ok) {
      setError(null);
      setEditing(false);
    } else {
      setError(result.message);
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label htmlFor={inputId} className={styles.label}>
        Username
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={styles.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NICKNAME_MAX * 2}
          autoComplete="nickname"
          autoCapitalize="words"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={busy}
        />
        <Button type="submit" variant="primary" disabled={busy}>
          {renaming ? 'Save' : submitLabel}
        </Button>
        {renaming && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setEditing(false);
              setError(null);
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
          {state.status === 'ready' && ` For now you are ${state.player.nickname}.`}
        </p>
      )}
      {!error && !renaming && (
        <p className={styles.note}>Only your username is saved, with your runs and scores.</p>
      )}
    </form>
  );
}
