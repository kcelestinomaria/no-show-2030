import { baseline } from '../../content/baseline';
import type { MapLink } from '../../domain/selectors';
import type { Option } from '../../domain/types';
import { Icon } from '../../ui/Icon';
import { actionNumber, actionTitle } from './actionLabels';
import type { Point } from './geometry';
import { statusIcon } from './MapLink';
import styles from './SystemMap.module.css';

export interface LinkTooltipProps {
  link: MapLink;
  at: Point;
  width: number;
  height: number;
  fromName: string;
  toName: string;
  option: Option;
}

export const statusText = { existing: 'Today', changed: 'Changed', new: 'New' } as const;

/** Shown while a link is hovered: the full sentence and the actions behind it. */
export function LinkTooltip({
  link,
  at,
  width,
  height,
  fromName,
  toName,
  option,
}: LinkTooltipProps) {
  const replaced = link.changes ? baseline.find((b) => b.id === link.changes)?.label : undefined;
  const below = at.y < height * 0.3;
  return (
    <div
      className={styles.tooltip}
      data-below={below}
      style={{ left: `${(at.x / width) * 100}%`, top: `${(at.y / height) * 100}%` }}
      aria-hidden="true"
    >
      <p className={styles.tooltipSentence}>
        <b>{fromName}</b> {link.label} <b>{toName}</b>
        {link.direction === 'two-way' && <span className={styles.tooltipMuted}> (both ways)</span>}
      </p>
      {replaced && <p className={styles.tooltipMuted}>Was: {replaced}</p>}
      <p className={styles.tooltipMeta}>
        <span className={styles.tooltipStatus} data-status={link.status}>
          {link.status !== 'existing' && <Icon name={statusIcon[link.status]} size={12} />}
          {statusText[link.status]}
        </span>
        {link.actionIds.length === 0 ? (
          <span className={styles.tooltipMuted}>Today’s system</span>
        ) : (
          link.actionIds.map((id) => (
            <span key={id} className={styles.tooltipAction}>
              {actionNumber(option, id)}. {actionTitle(option, id)}
            </span>
          ))
        )}
      </p>
    </div>
  );
}
