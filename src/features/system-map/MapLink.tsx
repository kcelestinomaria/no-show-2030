import { cx } from '../../lib/cx';
import type { LinkStatus } from '../../domain/selectors';
import { Icon } from '../../ui/Icon';
import { BADGE_RADIUS, FONT, type LabelGeometry, type LinkGeometry, type Point } from './geometry';
import type { Emphasis } from './MapNode';
import styles from './SystemMap.module.css';

export const statusIcon = { new: 'plus', changed: 'changed' } as const;

export function markerId(prefix: string, status: LinkStatus): string {
  return `${prefix}-arrow-${status}`;
}

/** Arrowheads, one per status so each takes its status colour. */
export function LinkMarkers({ prefix }: { prefix: string }) {
  return (
    <defs>
      {(['existing', 'changed', 'new'] as const).map((status) => (
        <marker
          key={status}
          id={markerId(prefix, status)}
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="9"
          markerHeight="9"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M0 1 L10 5 L0 9 Z" className={cx(styles.arrow, styles[status])} />
        </marker>
      ))}
    </defs>
  );
}

export interface MapLinkProps {
  geometry: LinkGeometry;
  markerPrefix: string;
  emphasis: Emphasis;
  leaving?: boolean;
  onHover: (id: string | null) => void;
}

/**
 * One relationship. Status shows three ways, never by colour alone:
 * today's links are thin and solid, changed links are thick and solid with a ↻ badge,
 * and new links are dashed with a + badge. Two-way links have an arrowhead at each end.
 */
export function MapLink({ geometry, markerPrefix, emphasis, leaving, onHover }: MapLinkProps) {
  const { link, d } = geometry;
  const marker = `url(#${markerId(markerPrefix, link.status)})`;
  return (
    <g
      className={cx(styles.link, styles[link.status], styles[emphasis], leaving && styles.leaving)}
      data-link-id={link.id}
      onMouseEnter={() => onHover(link.id)}
      onMouseLeave={() => onHover(null)}
    >
      {/* A wide invisible path makes thin links easy to hover. */}
      <path className={styles.hit} d={d} />
      <path
        className={styles.line}
        d={d}
        markerEnd={marker}
        markerStart={link.direction === 'two-way' ? marker : undefined}
      />
    </g>
  );
}

export interface LinkLabelProps {
  label: LabelGeometry;
  status: LinkStatus;
  emphasis: Emphasis;
  onHover: (id: string | null) => void;
}

export function LinkLabel({ label, status, emphasis, onHover }: LinkLabelProps) {
  const { x, y, w, h, text, linkId } = label;
  const icon = status === 'existing' ? null : statusIcon[status];
  const textX = icon ? x - w / 2 + 22 : x;
  return (
    <g
      className={cx(styles.label, styles[status], styles[emphasis])}
      onMouseEnter={() => onHover(linkId)}
      onMouseLeave={() => onHover(null)}
    >
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={h / 2} />
      {icon && (
        <g transform={`translate(${x - w / 2 + 6} ${y - 6})`} className={styles.labelIcon}>
          <Icon name={icon} size={12} />
        </g>
      )}
      <text
        x={textX}
        y={y}
        fontSize={FONT.label}
        textAnchor={icon ? 'start' : 'middle'}
        dominantBaseline="central"
      >
        {text}
      </text>
    </g>
  );
}

export interface LinkBadgeProps {
  linkId: string;
  at: Point;
  status: 'new' | 'changed';
  emphasis: Emphasis;
  onHover: (id: string | null) => void;
}

/** Marks a new or changed link whose label had no room. Hover it to read the label. */
export function LinkBadge({ linkId, at, status, emphasis, onHover }: LinkBadgeProps) {
  const r = BADGE_RADIUS;
  return (
    <g
      className={cx(styles.badge, styles[status], styles[emphasis])}
      aria-hidden="true"
      onMouseEnter={() => onHover(linkId)}
      onMouseLeave={() => onHover(null)}
    >
      <circle cx={at.x} cy={at.y} r={r} />
      <g transform={`translate(${at.x - 6} ${at.y - 6})`}>
        <Icon name={statusIcon[status]} size={12} />
      </g>
    </g>
  );
}
