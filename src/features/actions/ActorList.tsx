import { actors } from '../../content/actors';
import { actionsScreen } from '../../content/copy';
import { actionNumber, actionTitle, actorsFor } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { Chip } from '../../ui';
import styles from './ActorList.module.css';

export interface ActorListProps {
  option: Option;
  actions: readonly Action[];
}

const names = new Map(actors.map((a) => [a.id, a.name]));

/**
 * Every actor in the chosen actions, once, with their role in each. This includes actors
 * that have a role but no link on the map, such as drivers.
 */
export function ActorList({ option, actions }: ActorListProps) {
  const involved = actorsFor(actions);
  if (involved.length === 0) return <p className={styles.empty}>{actionsScreen.actorsEmpty}</p>;

  return (
    <ul className={styles.list}>
      {involved.map(({ actorId, roles }) => (
        <li key={actorId} className={styles.actor}>
          <h3 className={styles.name}>{names.get(actorId) ?? actorId}</h3>
          <ul className={styles.roles}>
            {roles.map(({ actionId, role }) => (
              <li key={actionId} className={styles.role}>
                <Chip title={actionTitle(option, actionId)}>{actionNumber(option, actionId)}</Chip>
                <span>{role}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
