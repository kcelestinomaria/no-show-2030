import type { ReactNode } from 'react';
import styles from './ScreenHeader.module.css';

export interface ScreenHeaderProps {
  /** A short line above the title. */
  eyebrow?: string;
  title: string;
  /** One or two sentences under the title. */
  children?: ReactNode;
}

/** The top of every screen: the screen's one h1, with an optional eyebrow and lead. */
export function ScreenHeader({ eyebrow, title, children }: ScreenHeaderProps) {
  return (
    <div className={styles.header}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      {/* Focusable from script only: the app moves focus here on a new step. */}
      <h1 className={styles.title} tabIndex={-1}>
        {title}
      </h1>
      {children && <div className={styles.lead}>{children}</div>}
    </div>
  );
}
