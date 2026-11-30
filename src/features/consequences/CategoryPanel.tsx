import { useId } from 'react';
import { consequencesScreen, eventTime } from '../../content/copy';
import { actionNumber, actionTitle, type ActionConsequence } from '../../domain/selectors';
import type { Option } from '../../domain/types';
import { Chip } from '../../ui';
import styles from './CategoryPanel.module.css';

/** A list that belongs to a category but is not a consequence, such as who benefits. */
export interface Extra {
  title: string;
  items: { actionId: string; text: string }[];
}

export interface CategoryPanelProps {
  title: string;
  option: Option;
  consequences: readonly ActionConsequence[];
  extra?: Extra;
}

/** One of the four categories: each consequence with its action and the events it depends on. */
export function CategoryPanel({ title, option, consequences, extra }: CategoryPanelProps) {
  const headingId = useId();
  const tag = (actionId: string) => (
    <Chip title={actionTitle(option, actionId)}>{actionNumber(option, actionId)}</Chip>
  );

  return (
    <section aria-labelledby={headingId} className={styles.panel}>
      <h2 id={headingId} className={styles.title}>
        {title}
      </h2>

      <ul className={styles.items}>
        {consequences.map((c) => (
          <li key={c.id} className={styles.item}>
            <p className={styles.text}>
              {tag(c.actionId)} {c.text}
            </p>
            <div className={styles.events}>
              <span className={styles.dependsOn}>{consequencesScreen.dependsOn}</span>
              <ul className={styles.eventList}>
                {c.dependsOn.map((event) => (
                  <li key={event.label} className={styles.event}>
                    <Chip tone={event.state}>{eventTime.states[event.state].label}</Chip>
                    <span>{event.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>

      {extra && extra.items.length > 0 && (
        <div className={styles.extra}>
          <h3 className={styles.extraTitle}>{extra.title}</h3>
          <ul className={styles.extraItems}>
            {extra.items.map(({ actionId, text }) => (
              <li key={`${actionId}-${text}`} className={styles.extraItem}>
                {tag(actionId)} <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
