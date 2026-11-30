import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { baseline } from '../../content/baseline';
import { buildSystemMap, type MapLink as MapLinkData } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { REDUCED_MOTION, useMediaQuery } from '../../lib/useMediaQuery';
import { layoutMap, placeLabels, pointAt, type LinkGeometry, type NodeGeometry } from './geometry';
import { LinkBadge, LinkLabel, LinkMarkers, MapLink } from './MapLink';
import { MapNode, type Emphasis } from './MapNode';
import { LinkTooltip } from './LinkTooltip';
import { usePresence } from './usePresence';
import styles from './SystemMap.module.css';

export interface SystemMapProps {
  /** The chosen strategy. Its position table and full link set fix the layout. */
  option: Option;
  /** The chosen actions, in any order. An empty list shows today's system. */
  actions: readonly Action[];
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
}

const EXIT_MS = 320;

/**
 * The system relationship map (C6–C11). Draws today's links plus the chosen actions'
 * links, with only the nodes those links use. Labels that do not fit wait for hover
 * or focus; the relationship list has every one as text.
 */
export function SystemMap({ option, actions, selectedNodeId, onSelectNode }: SystemMapProps) {
  const prefix = useId().replace(/:/g, '');
  const reduceMotion = useMediaQuery(REDUCED_MOTION);
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  const [focusNode, setFocusNode] = useState<string | null>(null);
  const [hoverLink, setHoverLink] = useState<string | null>(null);

  const frame = useMemo(() => buildSystemMap(option.actions, baseline), [option]);
  const map = useMemo(() => buildSystemMap(actions, baseline), [actions]);
  const geometry = useMemo(() => layoutMap(option.id, map, frame), [option.id, map, frame]);

  const exitMs = reduceMotion ? 0 : EXIT_MS;
  const nodes = usePresence(geometry.nodes, nodeKey, exitMs);
  const links = usePresence(geometry.links, linkKey, exitMs);

  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { from, to } of map.links) {
      counts.set(from, (counts.get(from) ?? 0) + 1);
      counts.set(to, (counts.get(to) ?? 0) + 1);
    }
    return counts;
  }, [map]);

  // A node or link removed from under the pointer or focus gets no mouseleave or
  // blur event. Forget it when the map changes, or the whole map would stay dimmed
  // around a node that is gone, and a returning link would come back highlighted.
  const [seenMap, setSeenMap] = useState(map);
  if (seenMap !== map) {
    setSeenMap(map);
    const present = new Set(map.nodeIds);
    if (hoverNode && !present.has(hoverNode)) setHoverNode(null);
    if (focusNode && !present.has(focusNode)) setFocusNode(null);
    if (hoverLink && !map.links.some((l) => l.id === hoverLink)) setHoverLink(null);
  }

  // What to emphasise: a hovered link, else a hovered, focused or selected node.
  const onMap = (id: string | null) => (id && map.nodeIds.includes(id) ? id : null);
  const activeNode = onMap(hoverNode) ?? onMap(focusNode) ?? onMap(selectedNodeId);
  const hoveredLink = geometry.links.find((l) => l.link.id === hoverLink) ?? null;
  const activeLinks = useMemo(() => {
    if (hoveredLink) return new Set([hoveredLink.link.id]);
    if (!activeNode) return null;
    return new Set(
      geometry.links
        .filter((l) => l.link.from === activeNode || l.link.to === activeNode)
        .map((l) => l.link.id),
    );
  }, [geometry, activeNode, hoveredLink]);
  const activeNodes = useMemo(() => {
    if (!activeLinks) return null;
    const ids = new Set<string>(activeNode && !hoveredLink ? [activeNode] : []);
    for (const l of geometry.links) {
      if (activeLinks.has(l.link.id)) ids.add(l.link.from).add(l.link.to);
    }
    return ids;
  }, [geometry, activeLinks, activeNode, hoveredLink]);

  // While a node is active, show labels for its links only, placed afresh so labels
  // that had no room in the full picture get a second chance.
  const shown = useMemo(() => {
    if (!activeLinks || hoveredLink) return geometry;
    const own = geometry.links.filter((l) => activeLinks.has(l.link.id));
    return placeLabels(geometry.nodes, own, geometry.width, geometry.height);
  }, [geometry, activeLinks, hoveredLink]);

  const emphasisOf = (active: boolean): Emphasis =>
    activeLinks ? (active ? 'active' : 'dim') : 'normal';
  const linkById = new Map(geometry.links.map((l) => [l.link.id, l.link]));
  const names = new Map(geometry.nodes.map((n) => [n.id, n.name]));

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && selectedNodeId) onSelectNode(null);
  };
  const select = (id: string) => onSelectNode(id === selectedNodeId ? null : id);
  const summaryId = `${prefix}-summary`;

  return (
    // The wrapper only listens for Escape bubbling up from the focusable nodes.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className={styles.wrap} onKeyDown={onKeyDown}>
      <p id={summaryId} className="sr-only">
        {summarise(map.links)} Select a node to see its role and links. The relationship list has
        the same information as text.
      </p>
      <svg
        className={styles.svg}
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        role="group"
        aria-label="System relationship map"
        aria-describedby={summaryId}
      >
        <LinkMarkers prefix={prefix} />
        <g aria-hidden="true">
          {links.map(({ item, leaving }) => (
            <MapLink
              key={item.link.id}
              geometry={item}
              markerPrefix={prefix}
              leaving={leaving}
              emphasis={emphasisOf(!!activeLinks?.has(item.link.id))}
              onHover={setHoverLink}
            />
          ))}
        </g>
        <g aria-hidden="true">
          {shown.badges.map((b) => {
            const status = linkById.get(b.linkId)?.status;
            if (status !== 'new' && status !== 'changed') return null;
            return (
              <LinkBadge
                key={b.linkId}
                linkId={b.linkId}
                at={b}
                onHover={setHoverLink}
                status={status}
                emphasis={emphasisOf(!!activeLinks?.has(b.linkId))}
              />
            );
          })}
          {shown.labels.map((label) => (
            <LinkLabel
              key={label.linkId}
              label={label}
              status={linkById.get(label.linkId)?.status ?? 'existing'}
              emphasis={emphasisOf(!!activeLinks?.has(label.linkId))}
              onHover={setHoverLink}
            />
          ))}
        </g>
        <g>
          {nodes.map(({ item, leaving }) => (
            <MapNode
              key={item.id}
              node={item}
              leaving={leaving}
              linkCount={linkCounts.get(item.id) ?? 0}
              selected={item.id === selectedNodeId}
              emphasis={emphasisOf(!!activeNodes?.has(item.id))}
              onSelect={select}
              onHover={setHoverNode}
              onFocusNode={setFocusNode}
            />
          ))}
        </g>
      </svg>
      {hoveredLink && (
        <LinkTooltip
          link={hoveredLink.link}
          at={pointAt(hoveredLink, 0.5)}
          width={geometry.width}
          height={geometry.height}
          fromName={names.get(hoveredLink.link.from) ?? hoveredLink.link.from}
          toName={names.get(hoveredLink.link.to) ?? hoveredLink.link.to}
          option={option}
        />
      )}
    </div>
  );
}

const nodeKey = (n: NodeGeometry) => n.id;
const linkKey = (l: LinkGeometry) => l.link.id;

function summarise(links: readonly MapLinkData[]): string {
  const count = (s: MapLinkData['status']) => links.filter((l) => l.status === s).length;
  const parts = [
    `${count('new')} new`,
    `${count('changed')} changed`,
    `${count('existing')} from today's system`,
  ];
  return `${links.length} relationships: ${parts.join(', ')}.`;
}
