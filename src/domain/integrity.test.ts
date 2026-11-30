import { describe, expect, it } from 'vitest';
import { systemNodes } from '../content/actors';
import { baseline } from '../content/baseline';
import { options } from '../content/options';
import { findContentProblems, type GameContent } from './integrity';
import { actorsFor, buildSystemMap, consequencesFor } from './selectors';
import { CONSEQUENCE_CATEGORIES, type Action, type Option } from './types';

describe('game content', () => {
  it('has no integrity problems', () => {
    expect(findContentProblems({ nodes: systemNodes, baseline, options })).toEqual([]);
  });

  it('has the five agreed baseline links', () => {
    expect(baseline).toHaveLength(5);
  });

  it('has the four strategies in the order of the brief', () => {
    expect(options.map((o) => o.title)).toEqual([
      'Better Freight Utilisation',
      'Multimodal Logistics',
      'Flexible Freight Demand',
      'Circular Vehicle Lifecycle',
    ]);
  });

  it('merges cleanly for all 28 strategy and action combinations', () => {
    const known = new Set(systemNodes.map((n) => n.id));
    for (const option of options) {
      for (let mask = 1; mask < 8; mask++) {
        const chosen = option.actions.filter((_, i) => mask & (1 << i));
        const { links, nodeIds } = buildSystemMap(chosen, baseline);
        expect(new Set(links.map((l) => l.id)).size).toBe(links.length);
        expect(nodeIds.filter((id) => !known.has(id))).toEqual([]);
        expect(links.some((l) => l.status === 'new')).toBe(true);
        expect(Object.values(consequencesFor(chosen)).flat()).toHaveLength(chosen.length * 4);
        expect(actorsFor(chosen).flatMap((a) => a.roles)).toHaveLength(
          chosen.reduce((n, a) => n + a.actors.length, 0),
        );
      }
    }
  });

  it('uses every registered node', () => {
    const used = new Set([
      ...baseline.flatMap((l) => [l.from, l.to]),
      ...options.flatMap((o) =>
        o.actions.flatMap((a) => [
          ...a.actors.map((x) => x.actorId),
          ...a.relationships.flatMap((l) => [l.from, l.to]),
        ]),
      ),
    ]);
    expect(systemNodes.map((n) => n.id).filter((id) => !used.has(id))).toEqual([]);
  });
});

describe('findContentProblems', () => {
  const goodAction = (id: string): Action => ({
    id,
    title: id,
    description: id,
    actors: [{ actorId: 'x', role: 'leads' }],
    relationships: [{ from: 'x', to: 'hub', label: 'builds', direction: 'one-way' }],
    consequences: CONSEQUENCE_CATEGORIES.map((category) => ({
      id: `${id}-${category}`,
      category,
      text: 'Something happens',
      dependsOn: [{ label: 'A pilot starts', state: 'adjacent' }],
    })),
    beneficiaries: ['x'],
    unintendedEffects: ['More traffic'],
  });

  const content = (first: Partial<Action> = {}, option: Partial<Option> = {}): GameContent => ({
    nodes: [
      { kind: 'actor', id: 'x', name: 'X', category: 'other' },
      { kind: 'element', id: 'hub', name: 'Hub' },
    ],
    baseline: [],
    options: [
      {
        id: 'o',
        title: 'O',
        focus: 'O',
        summary: 'O',
        actions: [{ ...goodAction('a1'), ...first }, goodAction('a2'), goodAction('a3')],
        ...option,
      },
    ],
  });

  it('accepts sound content', () => {
    expect(findContentProblems(content())).toEqual([]);
  });

  it.each<[string, GameContent, string]>([
    ['unknown actor', content({ actors: [{ actorId: 'z', role: 'r' }] }), 'unknown actor "z"'],
    [
      'element used as an actor',
      content({ actors: [{ actorId: 'hub', role: 'r' }] }),
      'unknown actor "hub"',
    ],
    ['linked actor without a role', content({ actors: [] }), 'linked actor "x" has no role'],
    [
      'unknown link node',
      content({ relationships: [{ from: 'x', to: 'z', label: 'l', direction: 'one-way' }] }),
      'unknown node "z"',
    ],
    [
      'unknown baseline node',
      {
        ...content(),
        baseline: [{ id: 'b', from: 'x', to: 'z', label: 'l', direction: 'one-way' }],
      },
      'baseline: unknown node "z"',
    ],
    ['wrong action count', content({}, { actions: [goodAction('a1')] }), 'expected 3 actions'],
    [
      'missing category',
      content({ consequences: goodAction('a1').consequences.slice(1) }),
      'no economic consequence',
    ],
    ['duplicate action id', content({ id: 'a2' }), 'duplicate action id: a2'],
    [
      'duplicate consequence id',
      content({ consequences: goodAction('a2').consequences }),
      'duplicate consequence id: a2-economic',
    ],
    [
      'one name for two nodes',
      {
        ...content(),
        nodes: [...content().nodes, { kind: 'element', id: 'y', name: 'Y', aliases: ['x'] }],
      },
      'duplicate node name: x',
    ],
    ['no beneficiaries', content({ beneficiaries: [] }), 'no beneficiaries'],
    ['no unintended effects', content({ unintendedEffects: [] }), 'no unintended effects'],
    [
      'consequence without events',
      content({
        consequences: goodAction('a1').consequences.map((c) => ({ ...c, dependsOn: [] })),
      }),
      'depends on no events',
    ],
    [
      'unknown changed link',
      content({
        relationships: [
          { from: 'x', to: 'hub', label: 'l', direction: 'one-way', changes: 'nope' },
        ],
      }),
      'unknown baseline link "nope"',
    ],
    [
      'event with two states',
      content({
        consequences: goodAction('a1').consequences.map((c) => ({
          ...c,
          dependsOn: [{ label: 'A pilot starts', state: 'thin' as const }],
        })),
      }),
      'event "A pilot starts" has two states',
    ],
    ['empty text', content({ title: ' ' }), 'a1 title: text is empty'],
  ])('reports %s', (_, broken, message) => {
    expect(findContentProblems(broken).join('\n')).toContain(message);
  });
});
