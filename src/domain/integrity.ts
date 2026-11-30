import { CONSEQUENCE_CATEGORIES } from './types';
import type { BaselineRelationship, Option, Relationship, SystemNode } from './types';

export interface GameContent {
  nodes: readonly SystemNode[];
  baseline: readonly BaselineRelationship[];
  options: readonly Option[];
}

const ACTIONS_PER_OPTION = 3;

/** Returns one message per problem. An empty list means the content is sound. */
export function findContentProblems({ nodes, baseline, options }: GameContent): string[] {
  const problems: string[] = [];
  const check = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const checkText = (text: string, where: string) =>
    check(text.trim() !== '', `${where}: text is empty`);
  const checkUnique = (values: readonly string[], what: string) => {
    const repeated = values.filter((value, i) => values.indexOf(value) !== i);
    for (const value of new Set(repeated)) problems.push(`duplicate ${what}: ${value}`);
  };

  const nodeIds = new Set(nodes.map((n) => n.id));
  const actorIds = new Set(nodes.filter((n) => n.kind === 'actor').map((n) => n.id));

  const baselineIds = new Set(baseline.map((b) => b.id));
  const checkLinks = (links: readonly Relationship[], where: string) => {
    for (const { from, to, label, changes } of links) {
      check(!changes || baselineIds.has(changes), `${where}: unknown baseline link "${changes}"`);
      for (const id of [from, to]) check(nodeIds.has(id), `${where}: unknown node "${id}"`);
      check(from !== to, `${where}: "${from}" links to itself`);
      checkText(label, `${where}: link label`);
    }
  };

  checkUnique(
    nodes.map((n) => n.id),
    'node id',
  );
  checkUnique(
    nodes.flatMap((n) => [n.name, ...(n.aliases ?? [])].map((name) => name.toLowerCase())),
    'node name',
  );
  for (const node of nodes) checkText(node.name, node.id);
  checkUnique(
    baseline.map((b) => b.id),
    'baseline id',
  );
  checkLinks(baseline, 'baseline');

  const actions = options.flatMap((o) => o.actions);
  checkUnique(
    options.map((o) => o.id),
    'option id',
  );
  checkUnique(
    actions.map((a) => a.id),
    'action id',
  );
  checkUnique(
    actions.flatMap((a) => a.consequences.map((c) => c.id)),
    'consequence id',
  );

  for (const option of options) {
    checkText(option.title, `${option.id} title`);
    checkText(option.focus, `${option.id} focus`);
    checkText(option.summary, `${option.id} summary`);
    check(
      option.actions.length === ACTIONS_PER_OPTION,
      `${option.id}: expected ${ACTIONS_PER_OPTION} actions, found ${option.actions.length}`,
    );
  }

  for (const action of actions) {
    checkText(action.title, `${action.id} title`);
    checkText(action.description, `${action.id} description`);
    checkLinks(action.relationships, action.id);

    check(action.actors.length > 0, `${action.id}: no actors`);
    checkUnique(
      action.actors.map((a) => a.actorId),
      `actor in ${action.id}`,
    );
    for (const { actorId, role } of action.actors) {
      check(actorIds.has(actorId), `${action.id}: unknown actor "${actorId}"`);
      checkText(role, `${action.id}: role of ${actorId}`);
    }

    // An actor drawn on the map must have a role to show when it is selected.
    const withRole = new Set(action.actors.map((a) => a.actorId));
    for (const id of new Set(action.relationships.flatMap(({ from, to }) => [from, to]))) {
      check(
        !actorIds.has(id) || withRole.has(id),
        `${action.id}: linked actor "${id}" has no role`,
      );
    }

    for (const category of CONSEQUENCE_CATEGORIES) {
      check(
        action.consequences.some((c) => c.category === category),
        `${action.id}: no ${category} consequence`,
      );
    }
    for (const { id, text, dependsOn } of action.consequences) {
      checkText(text, id);
      check(dependsOn.length > 0, `${id}: depends on no events`);
      for (const { label } of dependsOn) checkText(label, `${id}: event label`);
    }

    check(action.beneficiaries.length > 0, `${action.id}: no beneficiaries`);
    check(action.unintendedEffects.length > 0, `${action.id}: no unintended effects`);
    for (const text of [...action.beneficiaries, ...action.unintendedEffects]) {
      checkText(text, action.id);
    }
  }

  // The same event must be in the same state wherever it appears.
  const states = new Map<string, string>();
  for (const { label, state } of actions.flatMap((a) =>
    a.consequences.flatMap((c) => c.dependsOn),
  )) {
    check((states.get(label) ?? state) === state, `event "${label}" has two states`);
    states.set(label, state);
  }

  return problems;
}
