import type { ReactNode } from 'react';
import styles from './Kbd.module.css';

/** A keyboard key, as in "press <Kbd>Esc</Kbd>". */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className={styles.kbd}>{children}</kbd>;
}
