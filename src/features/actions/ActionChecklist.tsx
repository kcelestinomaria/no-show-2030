import { useId } from 'react';
import { actionsScreen } from '../../content/copy';
import type { Action, Option } from '../../domain/types';
import { cx } from '../../lib/cx';
import styles from './ActionChecklist.module.css';

export interface ActionChecklistProps {
  option: Option;
  chosen: readonly Action[];
  onToggle: (actionId: string) => void;
}

/**
 * The strategy's three actions as real checkboxes. The label (number and title) names the
 * checkbox, the description describes it, and the label's click area covers the whole card.
 */
export function ActionChecklist({ option, chosen, onToggle }: ActionChecklistProps) {
  const prefix = useId();
  return (
    <fieldset className={styles.fieldset}>
      {/* A heading inside the legend, so heading navigation reaches the checklist too. */}
      <legend className={styles.legend}>
        <h2 className={styles.heading}>{actionsScreen.actionsHeading}</h2>
      </legend>
      <ul className={styles.list}>
        {option.actions.map((action, i) => {
          const checked = chosen.some((a) => a.id === action.id);
          const id = `${prefix}-${action.id}`;
          return (
            <li key={action.id} className={cx(styles.item, checked && styles.checked)}>
              <input
                id={id}
                type="checkbox"
                className={styles.box}
                checked={checked}
                aria-describedby={`${id}-description`}
                onChange={() => onToggle(action.id)}
              />
              <label htmlFor={id} className={styles.label}>
                <span className="eyebrow">{actionsScreen.actionLabel(i + 1)}</span>{' '}
                <span className={styles.title}>{action.title}</span>
              </label>
              <p id={`${id}-description`} className={styles.description}>
                {action.description}
              </p>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
