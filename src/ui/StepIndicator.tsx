import { cx } from '../lib/cx';
import { Icon } from './Icon';
import styles from './StepIndicator.module.css';

export interface Step {
  id: string;
  label: string;
}

export interface StepIndicatorProps {
  steps: readonly Step[];
  /** Index of the current step. */
  current: number;
  /**
   * Called when the player picks an earlier step. Steps before the current one are
   * always reachable, so the player can never get stuck; later steps are not links.
   */
  onSelect?: (index: number) => void;
}

export function StepIndicator({ steps, current, onSelect }: StepIndicatorProps) {
  return (
    <nav aria-label="Progress" className={styles.nav}>
      <ol className={styles.list}>
        {steps.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo';
          const content = (
            <>
              <span className={styles.dot} aria-hidden="true">
                {state === 'done' ? <Icon name="check" size={12} /> : i + 1}
              </span>
              <span className={styles.label}>{step.label}</span>
            </>
          );
          return (
            <li key={step.id} className={cx(styles.step, styles[state])}>
              {state === 'done' && onSelect ? (
                <button
                  type="button"
                  className={styles.inner}
                  onClick={() => onSelect(i)}
                  aria-label={`Back to step ${i + 1}: ${step.label}`}
                >
                  {content}
                </button>
              ) : (
                <span
                  className={styles.inner}
                  aria-current={state === 'current' ? 'step' : undefined}
                >
                  {content}
                  {state !== 'current' && (
                    <span className="sr-only">{state === 'done' ? ' (done)' : ' (not yet)'}</span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
