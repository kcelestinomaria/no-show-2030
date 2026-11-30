import { describe, expect, it } from 'vitest';
import { actorsFor, buildSystemMap, consequencesFor } from './selectors';
import type { Action, Relationship } from './types';

function action(id: string, parts: Partial<Action> = {}): Action {
  return {
    id,
    title: id,
    description: id,
    actors: [],
    relationships: [],
    consequences: [],
    beneficiaries: [],
    unintendedEffects: [],
    ...parts,
  };
}

const oneWay = (from: string, to: string, label: string): Relationship => ({
  from,
  to,
  label,
  direction: 'one-way',
});
const twoWay = (from: string, to: string, label: string): Relationship => ({
  from,
  to,
  label,
  direction: 'two-way',
});

describe('actorsFor', () => {
  it('lists each actor once and tags every role with its action', () => {
    const result = actorsFor([
      action('a1', {
        actors: [
          { actorId: 'x', role: 'leads' },
          { actorId: 'y', role: 'pays' },
        ],
      }),
      action('a2', { actors: [{ actorId: 'x', role: 'shares data' }] }),
    ]);
    expect(result).toEqual([
      {
        actorId: 'x',
        roles: [
          { actionId: 'a1', role: 'leads' },
          { actionId: 'a2', role: 'shares data' },
        ],
      },
      { actorId: 'y', roles: [{ actionId: 'a1', role: 'pays' }] },
    ]);
  });

  it('is empty when nothing is chosen', () => {
    expect(actorsFor([])).toEqual([]);
  });
});

describe('buildSystemMap', () => {
  const baseline = [
    { id: 'sells', ...oneWay('m', 'h', 'sells to') },
    { id: 'finances', ...oneWay('b', 'h', 'finances') },
  ];
  const build = (...relationships: Relationship[][]) =>
    buildSystemMap(
      relationships.map((links, i) => action(`a${i + 1}`, { relationships: links })),
      baseline,
    );
  const summary = (map: ReturnType<typeof build>) =>
    map.links.map((l) => [l.from, l.to, l.label, l.status, l.actionIds]);

  it('shows only the baseline when nothing is chosen', () => {
    const map = build();
    expect(summary(map)).toEqual([
      ['m', 'h', 'sells to', 'existing', []],
      ['b', 'h', 'finances', 'existing', []],
    ]);
    expect(map.nodeIds).toEqual(['m', 'h', 'b']);
  });

  it('marks a link between unconnected nodes as new and adds its nodes', () => {
    const map = build([oneWay('m', 'hub', 'builds')]);
    expect(summary(map)).toContainEqual(['m', 'hub', 'builds', 'new', ['a1']]);
    expect(map.nodeIds).toContain('hub');
  });

  it('keeps an identical link as existing and records its action', () => {
    expect(summary(build([oneWay('m', 'h', 'sells to')]))).toContainEqual([
      'm',
      'h',
      'sells to',
      'existing',
      ['a1'],
    ]);
  });

  it('marks a link that names a baseline link as changed, and keeps the baseline link', () => {
    const map = build([{ ...oneWay('m', 'h', 'leases to'), changes: 'sells' }]);
    expect(summary(map)).toEqual([
      ['m', 'h', 'sells to', 'existing', []],
      ['b', 'h', 'finances', 'existing', []],
      ['m', 'h', 'leases to', 'changed', ['a1']],
    ]);
    expect(map.links[2].changes).toBe('sells');
  });

  it('does not treat a second link between the same nodes as a change', () => {
    expect(summary(build([oneWay('m', 'h', 'advises')]))).toContainEqual([
      'm',
      'h',
      'advises',
      'new',
      ['a1'],
    ]);
  });

  it('marks a merged link as changed if any action says so', () => {
    const link = oneWay('m', 'h', 'leases to');
    expect(summary(build([link], [{ ...link, changes: 'sells' }]))).toContainEqual([
      'm',
      'h',
      'leases to',
      'changed',
      ['a1', 'a2'],
    ]);
  });

  it('merges A↔B with B↔A and records both actions', () => {
    const links = build([twoWay('x', 'y', 'share')], [twoWay('y', 'x', 'share')]).links;
    expect(links.filter((l) => l.direction === 'two-way')).toMatchObject([
      { from: 'x', to: 'y', actionIds: ['a1', 'a2'] },
    ]);
  });

  it('merges one-way duplicates, recording an action once even if it repeats a link', () => {
    const link = oneWay('x', 'y', 'ships');
    expect(summary(build([link, link], [link]))).toContainEqual([
      'x',
      'y',
      'ships',
      'new',
      ['a1', 'a2'],
    ]);
  });

  it('keeps links with different labels or opposite one-way directions apart', () => {
    const map = build([
      oneWay('x', 'y', 'ships'),
      oneWay('x', 'y', 'pays'),
      oneWay('y', 'x', 'ships'),
    ]);
    expect(map.links.filter((l) => l.status === 'new')).toHaveLength(3);
  });

  it('gives every link a unique id and does not change its input', () => {
    const before = structuredClone(baseline);
    const { links } = build([twoWay('h', 'm', 'sells to'), oneWay('m', 'hub', 'builds')]);
    expect(new Set(links.map((l) => l.id)).size).toBe(links.length);
    expect(baseline).toEqual(before);
  });
});

describe('consequencesFor', () => {
  it('groups by category and links each consequence to its action', () => {
    const economic = { id: 'c1', category: 'economic', text: 'Costs fall', dependsOn: [] } as const;
    const risk = { id: 'c2', category: 'risk', text: 'Data leaks', dependsOn: [] } as const;
    expect(
      consequencesFor([
        action('a1', { consequences: [risk, economic] }),
        action('a2', { consequences: [{ ...risk, id: 'c3' }] }),
      ]),
    ).toEqual({
      economic: [{ ...economic, actionId: 'a1' }],
      environmental: [],
      system: [],
      risk: [
        { ...risk, actionId: 'a1' },
        { ...risk, id: 'c3', actionId: 'a2' },
      ],
    });
  });
});
