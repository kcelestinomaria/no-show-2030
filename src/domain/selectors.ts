import type {
  Action,
  BaselineRelationship,
  Consequence,
  ConsequenceCategory,
  Option,
  Relationship,
} from './types';

export interface ActorInvolvement {
  actorId: string;
  roles: { actionId: string; role: string }[];
}

/** The actors across the chosen actions, without duplicates, in order of first appearance. */
export function actorsFor(actions: readonly Action[]): ActorInvolvement[] {
  const byId = new Map<string, ActorInvolvement>();
  for (const action of actions) {
    for (const { actorId, role } of action.actors) {
      const entry = byId.get(actorId) ?? { actorId, roles: [] };
      entry.roles.push({ actionId: action.id, role });
      byId.set(actorId, entry);
    }
  }
  return [...byId.values()];
}

export type LinkStatus = 'existing' | 'changed' | 'new';

export interface MapLink extends Relationship {
  id: string;
  status: LinkStatus;
  /** The chosen actions that produced this link. Empty for an untouched baseline link. */
  actionIds: string[];
}

export interface SystemMap {
  /** Only the nodes that appear in a link. */
  nodeIds: string[];
  links: MapLink[];
}

function endpoints({ from, to, direction }: Relationship): [string, string] {
  return direction === 'two-way' && from > to ? [to, from] : [from, to];
}

function linkId(link: Relationship): string {
  return JSON.stringify([...endpoints(link), link.label, link.direction]);
}

/**
 * Merges the chosen actions' links with today's system. Baseline links always stay on the map.
 *
 * - existing: identical to a baseline link.
 * - changed: names the baseline link it changes.
 * - new: everything else.
 */
export function buildSystemMap(
  actions: readonly Action[],
  baseline: readonly BaselineRelationship[],
): SystemMap {
  const merged = new Map<string, MapLink>();

  for (const link of baseline) {
    const [from, to] = endpoints(link);
    const { label, direction } = link;
    const id = linkId(link);
    merged.set(id, { id, from, to, label, direction, status: 'existing', actionIds: [] });
  }

  for (const action of actions) {
    for (const link of action.relationships) {
      const id = linkId(link);
      let entry = merged.get(id);
      if (!entry) {
        const [from, to] = endpoints(link);
        const { label, direction } = link;
        entry = { id, from, to, label, direction, status: 'new', actionIds: [] };
        merged.set(id, entry);
      }
      if (link.changes && entry.status === 'new') {
        entry.status = 'changed';
        entry.changes = link.changes;
      }
      if (!entry.actionIds.includes(action.id)) entry.actionIds.push(action.id);
    }
  }

  const links = [...merged.values()];
  return { nodeIds: [...new Set(links.flatMap(({ from, to }) => [from, to]))], links };
}

export interface ActionConsequence extends Consequence {
  actionId: string;
}

/** Consequences grouped by category, each linked to its action. Every category is present. */
export function consequencesFor(
  actions: readonly Action[],
): Record<ConsequenceCategory, ActionConsequence[]> {
  const groups: Record<ConsequenceCategory, ActionConsequence[]> = {
    economic: [],
    environmental: [],
    system: [],
    risk: [],
  };
  for (const action of actions) {
    for (const consequence of action.consequences) {
      groups[consequence.category].push({ ...consequence, actionId: action.id });
    }
  }
  return groups;
}

/** An action's place in its strategy (1, 2 or 3), used as a short tag. 0 if not found. */
export function actionNumber(option: Option, actionId: string): number {
  return option.actions.findIndex((a) => a.id === actionId) + 1;
}

export function actionTitle(option: Option, actionId: string): string {
  return option.actions.find((a) => a.id === actionId)?.title ?? actionId;
}
