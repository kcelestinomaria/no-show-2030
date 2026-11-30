import { cx } from '../../lib/cx';
import { Icon } from '../../ui/Icon';
import styles from './Legend.module.css';

/** What the shapes and lines mean. One row, no prose. */
export function Legend() {
  return (
    <ul className={styles.legend} aria-label="Map key">
      <li>
        <svg width="34" height="16" aria-hidden="true">
          <rect className={styles.actor} x="1" y="1" width="32" height="14" rx="7" />
        </svg>
        Actor
      </li>
      <li>
        <svg width="34" height="16" aria-hidden="true">
          <path className={styles.element} d="M5 1H29L33 5V11L29 15H5L1 11V5Z" />
        </svg>
        System element
      </li>
      <li>
        <svg width="34" height="10" aria-hidden="true">
          <line className={cx(styles.line, styles.existing)} x1="1" y1="5" x2="33" y2="5" />
        </svg>
        Today
      </li>
      <li>
        <svg width="34" height="10" aria-hidden="true">
          <line className={cx(styles.line, styles.changed)} x1="1" y1="5" x2="33" y2="5" />
        </svg>
        <Icon name="changed" size={12} className={styles.changedIcon} />
        Changed
      </li>
      <li>
        <svg width="34" height="10" aria-hidden="true">
          <line className={cx(styles.line, styles.new)} x1="1" y1="5" x2="33" y2="5" />
        </svg>
        <Icon name="plus" size={12} className={styles.newIcon} />
        New
      </li>
    </ul>
  );
}
