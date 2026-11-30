import { useId, useMemo } from 'react';
import { systemNodes } from '../../content/actors';
import { baseline } from '../../content/baseline';
import { buildSystemMap, type LinkStatus, type MapLink } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { Chip } from '../../ui/Chip';
import { Icon } from '../../ui/Icon';
import { actionNumber, actionTitle } from './actionLabels';
import { statusIcon } from './MapLink';
import styles from './RelationshipList.module.css';

export interface RelationshipListProps {
  option: Option;
  actions: readonly Action[];
}

const groups: { status: LinkStatus; title: string }[] = [
  { status: 'new', title: 'New' },
  { status: 'changed', title: 'Changed' },
  { status: 'existing', title: 'Today' },
];

const names = new Map(systemNodes.map((n) => [n.id, n.name]));
const nameOf = (id: string) => names.get(id) ?? id;

/** The map as text (C12): every relationship, grouped by status. */
export function RelationshipList({ option, actions }: RelationshipListProps) {
  const map = useMemo(() => buildSystemMap(actions, baseline), [actions]);
  const prefix = useId();
  return (
    <div className={styles.list}>
      {groups.map(({ status, title }) => {
        const links = map.links.filter((l) => l.status === status);
        if (links.length === 0) return null;
        const headingId = `${prefix}-${status}`;
        return (
          <section key={status} aria-labelledby={headingId} className={styles.group}>
            <h4 id={headingId} className={styles.heading}>
              {title} <span className={styles.count}>{links.length}</span>
            </h4>
            <ul className={styles.items}>
              {links.map((link) => (
                <Row key={link.id} link={link} option={option} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Row({ link, option }: { link: MapLink; option: Option }) {
  const replaced = link.changes ? baseline.find((b) => b.id === link.changes)?.label : undefined;
  return (
    <li className={styles.item} data-status={link.status}>
      <span className={styles.marker} aria-hidden="true">
        {link.status !== 'existing' && <Icon name={statusIcon[link.status]} size={14} />}
      </span>
      <span className={styles.sentence}>
        <b>{nameOf(link.from)}</b> {link.label} <b>{nameOf(link.to)}</b>
        {link.direction === 'two-way' && (
          <span className={styles.muted}>
            {' '}
            <span aria-hidden="true">⇄</span>
            <span className="sr-only">(both ways)</span>
          </span>
        )}
        {replaced && <span className={styles.muted}> · was “{replaced}”</span>}
      </span>
      {link.actionIds.length > 0 && (
        <span className={styles.actions}>
          {link.actionIds.map((id) => (
            <Chip key={id} title={actionTitle(option, id)}>
              {actionNumber(option, id)}
            </Chip>
          ))}
        </span>
      )}
    </li>
  );
}
