import { useEffect, useRef, type KeyboardEvent } from 'react';
import { strategy } from '../../content/copy';
import { Button } from '../../ui';
import styles from './ConfirmSwitch.module.css';

export interface ConfirmSwitchProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Asks before a new strategy clears the player's actions. Focus starts on the safe choice,
 * and Escape keeps the current strategy.
 */
export function ConfirmSwitch({ message, onConfirm, onCancel }: ConfirmSwitchProps) {
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onCancel();
  };

  return (
    // The panel only listens for Escape bubbling up from its two buttons.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.panel} onKeyDown={onKeyDown}>
      <p className={styles.message} role="alert">
        {message}
      </p>
      <div className={styles.actions}>
        <Button variant="primary" size="sm" onClick={onConfirm}>
          {strategy.switch}
        </Button>
        <Button ref={keep} size="sm" onClick={onCancel}>
          {strategy.keep}
        </Button>
      </div>
    </div>
  );
}
