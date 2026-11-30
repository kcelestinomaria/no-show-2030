import type { Action, Consequence, ConsequenceCategory, Relationship } from './types';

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

/** Same pair of nodes. Order matters only when both links are one-way. */
function joinsSameNodes(a: Relationship, b: Relationship): boolean {
  if (a.from === b.from && a.to === b.to) return true;
  const anyTwoWay = a.direction === 'two-way' || b.direction === 'two-way';
  return anyTwoWay && a.from === b.to && a.to === b.from;
}

/**
 * Merges the chosen actions' links with today's system.
 *
 * - existing: identical to a baseline link.
 * - changed: joins the same nodes as a baseline link, with a different label or direction.
 *   It replaces that baseline link, unless an action also keeps the original.
 * - new: the baseline has no link between these nodes.
 */
export function buildSystemMap(
  actions: readonly Action[],
  baseline: readonly Relationship[],
): SystemMap {
  const baselineIds = new Set(baseline.map(linkId));
  const merged = new Map<string, MapLink>();

  const add = (link: Relationship, status: LinkStatus) => {
    const id = linkId(link);
    const existing = merged.get(id);
    if (existing) return existing;
    const [from, to] = endpoints(link);
    const { label, direction } = link;
    const created: MapLink = { id, from, to, label, direction, status, actionIds: [] };
    merged.set(id, created);
    return created;
  };

  for (const link of baseline) add(link, 'existing');

  for (const action of actions) {
    for (const link of action.relationships) {
      const status = baselineIds.has(linkId(link))
        ? 'existing'
        : baseline.some((today) => joinsSameNodes(today, link))
          ? 'changed'
          : 'new';
      const { actionIds } = add(link, status);
      if (!actionIds.includes(action.id)) actionIds.push(action.id);
    }
  }

  const all = [...merged.values()];
  const changed = all.filter((link) => link.status === 'changed');
  const links = all.filter(
    (link) =>
      link.status !== 'existing' ||
      link.actionIds.length > 0 ||
      !changed.some((replacement) => joinsSameNodes(replacement, link)),
  );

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
