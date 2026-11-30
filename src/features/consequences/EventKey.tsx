import { eventTime } from '../../content/copy';
import type { EventState } from '../../domain/types';
import { Chip, InfoTip } from '../../ui';
import styles from './EventKey.module.css';

const STATES: readonly EventState[] = ['thin', 'adjacent', 'in-motion'];

/** A reminder of the three event states from Screen A, with the definitions on demand. */
export function EventKey() {
  return (
    <section aria-labelledby="event-key" className={styles.key}>
      <h2 id="event-key" className="eyebrow">
        {eventTime.title}
      </h2>
      <ul className={styles.states}>
        {STATES.map((state) => (
          <li key={state} className={styles.state}>
            <Chip tone={state}>{eventTime.states[state].label}</Chip>
            <InfoTip label={eventTime.states[state].label}>{eventTime.states[state].text}</InfoTip>
          </li>
        ))}
      </ul>
    </section>
  );
}
