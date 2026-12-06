import { baseline } from '../content/baseline';
import { systemNodes } from '../content/actors';
import { buildSystemMap } from '../domain/selectors';
import type { Option } from '../domain/types';
import type { Context, Relation } from './types';

// Turns a strategy into what the model needs. It reads the same content as the game, so the
// model and the town can never disagree about which relationships exist.

/**
 * Who decides. Scania asks, so it is the other side. Same rule as the game's town.ts, kept here
 * so the model has no dependency on the game.
 */
export function deciderOf(from: string, to: string): string {
  const isActor = (id: string) => systemNodes.find((n) => n.id === id)?.kind === 'actor';
  const order = from === 'scania' ? [to, from] : to === 'scania' ? [from, to] : [from, to];
  return order.find((id) => id !== 'scania' && isActor(id)) ?? order.find(isActor) ?? from;
}

function uniqueEvents(list: { label: string; state: Relation['econEvents'][number]['state'] }[]) {
  const seen = new Map<string, (typeof list)[number]>();
  for (const e of list) seen.set(e.label, e);
  return [...seen.values()];
}

/**
 * One relation per delivery (new or changed link). Value and avoided emissions come from the
 * action's own consequences: one unit per economic or environmental consequence, shared across
 * the action's relationships. These are index units, not euros (decision 0001).
 */
export function buildContext(option: Option): Context {
  const map = buildSystemMap(option.actions, baseline);
  const relations: Relation[] = [];

  for (const link of map.links) {
    if (link.status === 'existing') continue;
    const actions = option.actions.filter((a) => link.actionIds.includes(a.id));
    const econ = actions.flatMap((a) => a.consequences.filter((x) => x.category === 'economic'));
    const env = actions.flatMap((a) =>
      a.consequences.filter((x) => x.category === 'environmental'),
    );
    const shared = Math.max(
      1,
      actions.reduce((n, a) => n + a.relationships.length, 0) / Math.max(1, actions.length),
    );
    relations.push({
      id: link.id,
      from: link.from,
      to: link.to,
      label: link.label,
      decider: deciderOf(link.from, link.to),
      kind: link.status === 'changed' ? 'changed' : 'new',
      actionIds: link.actionIds,
      value: Math.max(0.5, econ.length) / shared,
      avoided: Math.max(0.5, env.length) / shared,
      econEvents: uniqueEvents(econ.flatMap((x) => x.dependsOn)),
      envEvents: uniqueEvents(env.flatMap((x) => x.dependsOn)),
      replacesId: link.changes,
    });
  }

  return {
    optionId: option.id,
    relations,
    actions: option.actions.map((a) => ({
      id: a.id,
      relationIds: relations.filter((r) => r.actionIds.includes(a.id)).map((r) => r.id),
    })),
  };
}
