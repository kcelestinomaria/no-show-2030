import { describe, expect, it } from 'vitest';
import { systemNodes } from '../content/actors';
import { baseline } from '../content/baseline';
import { options } from '../content/options';
import { findContentProblems, type GameContent } from './integrity';
import { CONSEQUENCE_CATEGORIES, type Action, type Option } from './types';

describe('game content', () => {
  it('has no integrity problems', () => {
    expect(findContentProblems({ nodes: systemNodes, baseline, options })).toEqual([]);
  });

  it('has the five agreed baseline links', () => {
    expect(baseline).toHaveLength(5);
  });

  // Waiting for L7. Turn into a real test once the strategies are written.
  it.todo('has exactly four strategies');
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
      { ...content(), baseline: [{ from: 'x', to: 'z', label: 'l', direction: 'one-way' }] },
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
    ['empty text', content({ title: ' ' }), 'a1 title: text is empty'],
  ])('reports %s', (_, broken, message) => {
    expect(findContentProblems(broken).join('\n')).toContain(message);
  });
});
