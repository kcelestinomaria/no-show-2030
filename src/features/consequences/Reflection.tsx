import { reflection } from '../../content/copy';
import styles from './Reflection.module.css';

/** The closing questions: can these choices meet both goals? */
export function Reflection() {
  return (
    <section aria-labelledby="reflection" className={styles.panel}>
      <h2 id="reflection" className={styles.title}>
        {reflection.title}
      </h2>
      <ul className={styles.questions}>
        {reflection.questions.map((q) => (
          <li key={q}>{q}</li>
        ))}
      </ul>
    </section>
  );
}
