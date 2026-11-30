import { intro } from '../../content/copy';
import { ScreenHeader } from '../../ui';
import styles from './IntroScreen.module.css';

/** The scenario, and the four steps the player is about to take. */
export function IntroScreen() {
  const [role, ...scenario] = intro.paragraphs;
  return (
    <>
      <ScreenHeader eyebrow={role} title={intro.title}>
        {scenario.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </ScreenHeader>

      <section aria-labelledby="intro-flow">
        <h2 id="intro-flow" className={styles.heading}>
          {intro.flowTitle}
        </h2>
        <ol className={styles.flow}>
          {intro.flow.map((step, i) => (
            <li key={step.title} className={styles.step}>
              <span className={styles.number} aria-hidden="true">
                {i + 1}
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
