import { describe, expect, it } from 'vitest';
import { baseline } from '../../content/baseline';
import { options } from '../../content/options';
import { buildSystemMap } from '../../domain/selectors';
import { actionSubsets } from './combinations';
import { findLayoutIssues, layoutMap, overlaps, parallelOffsets, wrapName } from './geometry';
import { layouts } from './layouts';

const combinations = options.flatMap((option) => {
  const frame = buildSystemMap(option.actions, baseline);
  return actionSubsets(option).map((actions) => ({
    name: `${option.title}: ${actions.map((a) => option.actions.indexOf(a) + 1).join('+')}`,
    option,
    frame,
    map: buildSystemMap(actions, baseline),
  }));
});

describe('wrapName', () => {
  it('keeps short names on one line', () => {
    expect(wrapName('Scania')).toEqual(['Scania']);
    expect(wrapName('Battery-swapping')).toEqual(['Battery-swapping']);
  });

  it('splits long names into two balanced lines', () => {
    expect(wrapName('Freight customers')).toEqual(['Freight', 'customers']);
    expect(wrapName('Warehousing and distribution centres')).toEqual([
      'Warehousing and',
      'distribution centres',
    ]);
  });
});

describe('position tables', () => {
  it('place every node that each strategy can show', () => {
    for (const option of options) {
      const { nodeIds } = buildSystemMap(option.actions, baseline);
      const placed = Object.keys(layouts[option.id]?.positions ?? {});
      expect(placed.sort(), option.id).toEqual([...nodeIds].sort());
    }
  });
});

// C14: all 28 combinations (4 strategies × 7 non-empty action sets).
describe('layout of every combination', () => {
  it('covers 28 combinations', () => {
    expect(combinations).toHaveLength(28);
  });

  it.each(combinations)(
    '$name: no overlapping nodes or labels, no link through a node',
    ({ option, frame, map }) => {
      expect(findLayoutIssues(layoutMap(option.id, map, frame))).toEqual([]);
    },
  );

  it.each(combinations)(
    '$name: every new or changed link shows its status',
    ({ option, frame, map }) => {
      const g = layoutMap(option.id, map, frame);
      const marked = new Set([...g.labels, ...g.badges].map((m) => m.linkId));
      const unmarked = g.links
        .filter((l) => l.link.status !== 'existing' && !marked.has(l.link.id))
        .map((l) => l.link.label);
      expect(unmarked).toEqual([]);
    },
  );

  it.each(combinations)('$name: badges do not overlap anything', ({ option, frame, map }) => {
    const g = layoutMap(option.id, map, frame);
    const boxes = g.badges.map((b) => ({ ...b, w: 16, h: 16 }));
    boxes.forEach((b, i) => {
      expect(g.nodes.some((n) => overlaps(b, n))).toBe(false);
      expect(g.labels.some((l) => overlaps(b, l))).toBe(false);
      expect(boxes.slice(i + 1).some((o) => overlaps(b, o))).toBe(false);
    });
  });

  it.each(combinations)(
    '$name: links keep the curve they have in the full strategy',
    ({ option, frame, map }) => {
      const full = layoutMap(option.id, frame, frame);
      const part = layoutMap(option.id, map, frame);
      const fullPaths = new Map(full.links.map((l) => [l.link.id, l.d]));
      for (const l of part.links) expect(l.d).toBe(fullPaths.get(l.link.id));
    },
  );
});

describe('parallel links', () => {
  it('give each link between the same two nodes its own curve', () => {
    for (const option of options) {
      const frame = buildSystemMap(option.actions, baseline);
      const g = layoutMap(option.id, frame, frame);
      const paths = g.links.map((l) => l.d);
      expect(new Set(paths).size, option.id).toBe(paths.length);
    }
  });

  it('spread symmetrically around the straight line', () => {
    const option = options.find((o) => o.id === 'circular-vehicle-lifecycle')!;
    const frame = buildSystemMap(option.actions, baseline);
    const offsets = parallelOffsets(frame);
    const pair = frame.links.filter(
      (l) => [l.from, l.to].sort().join() === ['hauliers', 'scania'].join(),
    );
    expect(pair).toHaveLength(6);
    const values = pair.map((l) => offsets.get(l.id)!);
    expect(values.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
    expect(new Set(values).size).toBe(6);
  });
});

describe('fallback layout', () => {
  it('still renders a strategy that has no position table', () => {
    const option = options[0];
    const map = buildSystemMap(option.actions, baseline);
    const g = layoutMap('unknown-strategy', map, map);
    expect(g.nodes).toHaveLength(map.nodeIds.length);
    expect(g.links).toHaveLength(map.links.length);
  });
});
