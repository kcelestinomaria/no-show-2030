import type { ReactNode } from 'react';
import { actionsScreen } from '../../content/copy';
import type { Action, Option } from '../../domain/types';
import { ScreenHeader } from '../../ui';
import { ActionChecklist } from './ActionChecklist';
import { ActorList } from './ActorList';
import styles from './ActionsScreen.module.css';

export interface ActionsScreenProps {
  option: Option;
  /** The chosen actions, in the strategy's order. */
  actions: readonly Action[];
  onToggle: (actionId: string) => void;
  /** The system map for these actions. The app supplies it, so features stay independent. */
  map: ReactNode;
}

/** Screen C: pick actions, see who is involved, and see how the system changes. */
export function ActionsScreen({ option, actions, onToggle, map }: ActionsScreenProps) {
  return (
    <>
      <ScreenHeader eyebrow={option.title} title={actionsScreen.title}>
        <p>{actionsScreen.lead(option.title)}</p>
      </ScreenHeader>

      <div className={styles.sections}>
        <ActionChecklist option={option} chosen={actions} onToggle={onToggle} />

        <section aria-labelledby="actors-heading" className={styles.section}>
          <h2 id="actors-heading" className={styles.heading}>
            {actionsScreen.actorsHeading}
          </h2>
          <ActorList option={option} actions={actions} />
        </section>

        <section aria-labelledby="map-heading" className={styles.section}>
          <h2 id="map-heading" className={styles.heading}>
            {actionsScreen.mapHeading}
          </h2>
          <p className={styles.lead}>{actionsScreen.mapLead}</p>
          {map}
        </section>
      </div>
    </>
  );
}
