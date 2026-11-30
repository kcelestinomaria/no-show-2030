import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';
import styles from './Card.module.css';

export interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'li';
  /** Raised cards sit on the page; flat cards sit inside another card. */
  tone?: 'raised' | 'flat';
  /** Draws the selected outline, for example on the chosen strategy. */
  selected?: boolean;
  children: ReactNode;
}

export function Card({
  as: Tag = 'div',
  tone = 'raised',
  selected = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      className={cx(styles.card, styles[tone], selected && styles.selected, className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
