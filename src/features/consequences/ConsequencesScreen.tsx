import { consequenceCategories, consequencesScreen, navigation } from '../../content/copy';
import { actionNumber, actionTitle, consequencesFor } from '../../domain/selectors';
import {
  CONSEQUENCE_CATEGORIES,
  type Action,
  type ConsequenceCategory,
  type Option,
} from '../../domain/types';
import { Button, Chip, ScreenHeader } from '../../ui';
import { CategoryPanel, type Extra } from './CategoryPanel';
import { EventKey } from './EventKey';
import { Reflection } from './Reflection';
import styles from './ConsequencesScreen.module.css';

export interface ConsequencesScreenProps {
  option: Option;
  actions: readonly Action[];
  onTryAnother: () => void;
  onRestart: () => void;
}

/** Screen D: the consequences in four categories, then a reflection. */
export function ConsequencesScreen({
  option,
  actions,
  onTryAnother,
  onRestart,
}: ConsequencesScreenProps) {
  const byCategory = consequencesFor(actions);
  // The agreed extra detail sits where the brief's table asks for it: beneficiaries under
  // Economic Value, unintended consequences under Risks and Trade-offs.
  const extras: Partial<Record<ConsequenceCategory, Extra>> = {
    economic: {
      title: consequencesScreen.beneficiaries,
      items: actions.flatMap((a) => a.beneficiaries.map((text) => ({ actionId: a.id, text }))),
    },
    risk: {
      title: consequencesScreen.unintendedEffects,
      items: actions.flatMap((a) => a.unintendedEffects.map((text) => ({ actionId: a.id, text }))),
    },
  };

  return (
    <>
      <ScreenHeader eyebrow={option.title} title={consequencesScreen.title}>
        <p>{consequencesScreen.lead}</p>
      </ScreenHeader>

      <div className={styles.key}>
        <section aria-labelledby="chosen-actions">
          <h2 id="chosen-actions" className="eyebrow">
            {consequencesScreen.chosenLabel}
          </h2>
          <ul className={styles.chosen}>
            {actions.map((action) => (
              <li key={action.id}>
                <Chip>{actionNumber(option, action.id)}</Chip> {actionTitle(option, action.id)}
              </li>
            ))}
          </ul>
        </section>
        <EventKey />
      </div>

      <div className={styles.grid}>
        {CONSEQUENCE_CATEGORIES.map((category) => (
          <CategoryPanel
            key={category}
            title={consequenceCategories[category]}
            option={option}
            consequences={byCategory[category]}
            extra={extras[category]}
          />
        ))}
      </div>

      <Reflection />

      <div className={styles.end}>
        <Button variant="primary" icon="back" onClick={onTryAnother}>
          {consequencesScreen.tryAnother}
        </Button>
        <Button icon="restart" onClick={onRestart}>
          {navigation.restart}
        </Button>
      </div>
    </>
  );
}
