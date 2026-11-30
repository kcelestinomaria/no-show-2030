import type { ReactNode } from 'react';
import { cx } from '../lib/cx';
import { Icon, type IconName } from './Icon';
import styles from './Chip.module.css';

export type ChipTone = 'neutral' | 'accent' | 'new' | 'changed' | 'thin' | 'adjacent' | 'in-motion';

export interface ChipProps {
  tone?: ChipTone;
  icon?: IconName;
  /** Full text for a short chip, such as "1" for "Action 1: Fleet Management…". */
  title?: string;
  children: ReactNode;
}

/** A small, non-interactive tag: an action number, a link status, an event state. */
export function Chip({ tone = 'neutral', icon, title, children }: ChipProps) {
  return (
    <span className={cx(styles.chip, styles[tone])} title={title}>
      {icon && <Icon name={icon} size={12} />}
      {children}
      {title && <span className="sr-only">: {title}</span>}
    </span>
  );
}
