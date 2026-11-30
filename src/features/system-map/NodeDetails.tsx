import { systemNodes } from '../../content/actors';
import { actorsFor } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { Chip } from '../../ui/Chip';
import { Icon } from '../../ui/Icon';
import { actionNumber, actionTitle } from './actionLabels';
import styles from './NodeDetails.module.css';

export interface NodeDetailsProps {
  nodeId: string;
  option: Option;
  actions: readonly Action[];
  onClose: () => void;
}

/** The selected node's role in each chosen action (C10). */
export function NodeDetails({ nodeId, option, actions, onClose }: NodeDetailsProps) {
  const node = systemNodes.find((n) => n.id === nodeId);
  const roles = actorsFor(actions).find((a) => a.actorId === nodeId)?.roles ?? [];
  const name = node?.name ?? nodeId;

  return (
    <section className={styles.panel} aria-label={`About ${name}`}>
      <header className={styles.header}>
        <h4 className={styles.name}>{name}</h4>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
          <Icon name="close" size={14} />
        </button>
      </header>
      {roles.length > 0 ? (
        <ul className={styles.roles}>
          {roles.map(({ actionId, role }) => (
            <li key={actionId}>
              <Chip title={actionTitle(option, actionId)}>{actionNumber(option, actionId)}</Chip>
              <span>{role}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.none}>
          {node?.kind === 'element'
            ? 'A facility or outcome, not an actor.'
            : 'Part of today’s system. No role in the chosen actions.'}
        </p>
      )}
    </section>
  );
}
