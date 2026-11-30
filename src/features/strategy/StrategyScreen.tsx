import { useState } from 'react';
import { strategy } from '../../content/copy';
import { options } from '../../content/options';
import type { Option } from '../../domain/types';
import { Card, Chip, ScreenHeader } from '../../ui';
import { ConfirmSwitch } from './ConfirmSwitch';
import styles from './StrategyScreen.module.css';

export interface StrategyScreenProps {
  /** The chosen strategy, if any. */
  selectedId: string | null;
  /** How many actions are chosen for it. Switching strategy clears them. */
  actionCount: number;
  onChoose: (optionId: string) => void;
}

const buttonId = (option: Option) => `strategy-${option.id}`;

/** Screen B: the four strategies as cards. One choice; switching asks first if it loses work. */
export function StrategyScreen({ selectedId, actionCount, onChoose }: StrategyScreenProps) {
  const selected = options.find((o) => o.id === selectedId);
  const [pending, setPending] = useState<Option | null>(null);

  const choose = (option: Option) => {
    setPending(null);
    if (option.id === selectedId) return;
    if (selected && actionCount > 0) setPending(option);
    else onChoose(option.id);
  };

  const settle = (confirmed: boolean) => {
    if (!pending) return;
    if (confirmed) onChoose(pending.id);
    setPending(null);
    // Back to the card the player ends up with, so focus is not lost with the panel.
    const kept = confirmed ? pending : selected;
    if (kept) document.getElementById(buttonId(kept))?.focus();
  };

  return (
    <>
      <ScreenHeader title={strategy.title}>
        <p>{strategy.lead}</p>
      </ScreenHeader>

      {pending && selected && (
        <ConfirmSwitch
          message={strategy.confirmSwitch(pending.title, selected.title, actionCount)}
          onConfirm={() => settle(true)}
          onCancel={() => settle(false)}
        />
      )}

      <ul className={styles.grid}>
        {options.map((option, i) => {
          const isSelected = option.id === selectedId;
          return (
            <Card as="li" key={option.id} selected={isSelected} className={styles.card}>
              <div className={styles.top}>
                <p className="eyebrow">{strategy.optionLabel(i + 1)}</p>
                {isSelected && (
                  <Chip tone="accent" icon="check">
                    {strategy.chosen}
                  </Chip>
                )}
              </div>
              <h2 className={styles.title}>
                <button
                  id={buttonId(option)}
                  type="button"
                  className={styles.choose}
                  aria-pressed={isSelected}
                  aria-describedby={`${buttonId(option)}-focus`}
                  onClick={() => choose(option)}
                >
                  {option.title}
                </button>
              </h2>
              <p id={`${buttonId(option)}-focus`} className={styles.focus}>
                <span className="sr-only">{strategy.focusLabel}:</span> {option.focus}
              </p>
              <p className={styles.summary}>{option.summary}</p>
            </Card>
          );
        })}
      </ul>
    </>
  );
}
