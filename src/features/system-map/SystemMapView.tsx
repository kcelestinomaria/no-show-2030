import { useMemo, useState } from 'react';
import { baseline } from '../../content/baseline';
import { buildSystemMap } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { cx } from '../../lib/cx';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { Icon } from '../../ui/Icon';
import { Legend } from './Legend';
import { NodeDetails } from './NodeDetails';
import { RelationshipList } from './RelationshipList';
import { SystemMap } from './SystemMap';
import styles from './SystemMapView.module.css';

export interface SystemMapViewProps {
  option: Option;
  /** The chosen actions. Pass a stable array (memoised), so links animate only on change. */
  actions: readonly Action[];
}

export const NARROW = '(max-width: 640px)';

type View = 'map' | 'list';

/**
 * Everything Screen C needs for relationships: the map, its key, the selected node's
 * role, and the same content as a list. Narrow screens open on the list (C13).
 */
export function SystemMapView({ option, actions }: SystemMapViewProps) {
  const narrow = useMediaQuery(NARROW);
  const [choice, setChoice] = useState<View | null>(null);
  const view: View = choice ?? (narrow ? 'list' : 'map');
  const [selected, setSelected] = useState<string | null>(null);

  // A node that left the map (its action was unticked) is no longer selected.
  const nodeIds = useMemo(() => buildSystemMap(actions, baseline).nodeIds, [actions]);
  const selectedNode = selected && nodeIds.includes(selected) ? selected : null;

  return (
    <div className={styles.view}>
      <div className={styles.toolbar}>
        <div className={styles.toggle} role="group" aria-label="Show relationships as">
          {(['map', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={cx(styles.toggleButton, view === v && styles.on)}
              aria-pressed={view === v}
              onClick={() => setChoice(v)}
            >
              <Icon name={v} size={14} />
              {v === 'map' ? 'Map' : 'List'}
            </button>
          ))}
        </div>
        {view === 'map' && <Legend />}
      </div>

      {view === 'map' ? (
        <>
          <div className={styles.scroller}>
            <div className={styles.canvas}>
              <SystemMap
                option={option}
                actions={actions}
                selectedNodeId={selectedNode}
                onSelectNode={setSelected}
              />
            </div>
          </div>
          <div aria-live="polite">
            {selectedNode && (
              <NodeDetails
                nodeId={selectedNode}
                option={option}
                actions={actions}
                onClose={() => setSelected(null)}
              />
            )}
          </div>
        </>
      ) : (
        <RelationshipList option={option} actions={actions} />
      )}
    </div>
  );
}
