import { eventTime, leverage } from '../../content/copy';
import { options } from '../../content/options';
import type { EventState } from '../../domain/types';
import { Card, Chip, ScreenHeader } from '../../ui';
import styles from './LeverageScreen.module.css';

const STATES: readonly EventState[] = ['thin', 'adjacent', 'in-motion'];

/** Screen A: the leverage point, the event-time idea, and the four strategies ahead. */
export function LeverageScreen() {
  return (
    <>
      <ScreenHeader eyebrow={leverage.basis} title={leverage.title}>
        <p>{leverage.text}</p>
      </ScreenHeader>

      <section aria-labelledby="event-time" className={styles.section}>
        <h2 id="event-time" className={styles.quote}>
          {eventTime.title}
        </h2>
        <p className={styles.intro}>{eventTime.intro}</p>

        <div className={styles.compare}>
          {[eventTime.linear, eventTime.event].map(({ title, text }) => (
            <Card key={title} tone="flat">
              <h3 className={styles.cardTitle}>{title}</h3>
              <p className={styles.cardText}>{text}</p>
            </Card>
          ))}
        </div>

        <ul className={styles.states}>
          {STATES.map((state) => (
            <li key={state} className={styles.state}>
              <Chip tone={state}>{eventTime.states[state].label}</Chip>
              <span>{eventTime.states[state].text}</span>
            </li>
          ))}
        </ul>

        <p className={styles.note}>
          {eventTime.source} {eventTime.caution}
        </p>
      </section>

      <section aria-labelledby="strategies" className={styles.section}>
        <h2 id="strategies" className={styles.heading}>
          {leverage.optionsIntro}
        </h2>
        <ol className={styles.options}>
          {options.map((option) => (
            <li key={option.id} className={styles.option}>
              <span className={styles.optionTitle}>{option.title}</span>
              <span className={styles.optionFocus}>{option.focus}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
