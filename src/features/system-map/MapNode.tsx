import type { KeyboardEvent } from 'react';
import { cx } from '../../lib/cx';
import { FONT, type NodeGeometry } from './geometry';
import styles from './SystemMap.module.css';

export type Emphasis = 'normal' | 'active' | 'dim';

export interface MapNodeProps {
  node: NodeGeometry;
  emphasis: Emphasis;
  selected: boolean;
  leaving?: boolean;
  /** Number of links on the map now, read out with the name. */
  linkCount: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onFocusNode: (id: string | null) => void;
}

/** An octagon: system elements are facilities and outcomes, not organisations. */
function chamferPath({ x, y, w, h }: NodeGeometry): string {
  const c = Math.min(10, h / 3);
  const l = x - w / 2;
  const r = x + w / 2;
  const t = y - h / 2;
  const b = y + h / 2;
  return `M${l + c} ${t}H${r - c}L${r} ${t + c}V${b - c}L${r - c} ${b}H${l + c}L${l} ${b - c}V${t + c}Z`;
}

/**
 * One node. Actors are pills; system elements are octagons with a lighter fill.
 * Scania, the player's company, is filled dark. Each node is a keyboard stop.
 */
export function MapNode({
  node,
  emphasis,
  selected,
  leaving = false,
  linkCount,
  onSelect,
  onHover,
  onFocusNode,
}: MapNodeProps) {
  const { id, x, y, w, h, lines, kind, hero, name } = node;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(id);
    }
  };
  const kindText = kind === 'actor' ? 'actor' : 'system element';
  const lineHeight = FONT.node * 1.25;
  const firstLine = y - ((lines.length - 1) * lineHeight) / 2;

  return (
    <g
      className={cx(
        styles.node,
        styles[kind],
        hero && styles.hero,
        styles[emphasis],
        selected && styles.selected,
        leaving && styles.leaving,
      )}
      data-node-id={id}
      role="button"
      tabIndex={leaving ? -1 : 0}
      aria-pressed={selected}
      aria-label={`${name}, ${kindText}, ${linkCount} ${linkCount === 1 ? 'link' : 'links'}`}
      onClick={() => onSelect(id)}
      onKeyDown={onKeyDown}
      onMouseEnter={() => onHover(id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onFocusNode(id)}
      onBlur={() => onFocusNode(null)}
    >
      {kind === 'actor' ? (
        <rect
          className={styles.shape}
          x={x - w / 2}
          y={y - h / 2}
          width={w}
          height={h}
          rx={Math.min(h / 2, 18)}
        />
      ) : (
        <path className={styles.shape} d={chamferPath(node)} />
      )}
      <text className={styles.nodeText} x={x} fontSize={FONT.node} aria-hidden="true">
        {lines.map((line, i) => (
          <tspan key={line} x={x} y={firstLine + i * lineHeight} dominantBaseline="central">
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
