import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseline } from '../../content/baseline';
import { options } from '../../content/options';
import { buildSystemMap } from '../../domain/selectors';
import type { Action, Option } from '../../domain/types';
import { SystemMap } from './SystemMap';
import { NARROW, SystemMapView } from './SystemMapView';

const bfu = options.find((o) => o.id === 'better-freight-utilisation')!;

function Harness({ option, actions }: { option: Option; actions: readonly Action[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <SystemMap
      option={option}
      actions={actions}
      selectedNodeId={selected}
      onSelectNode={setSelected}
    />
  );
}

const nodeEls = (c: HTMLElement) => c.querySelectorAll('[data-node-id]');
const linkEls = (c: HTMLElement) => c.querySelectorAll('[data-link-id]');

function mockMatchMedia(matching: string[]) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: matching.includes(query),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// C15: the right number of nodes and links.
describe('SystemMap: what it draws', () => {
  it('shows today’s system when no action is chosen', () => {
    const { container } = render(<Harness option={bfu} actions={[]} />);
    expect(nodeEls(container)).toHaveLength(6);
    expect(linkEls(container)).toHaveLength(baseline.length);
  });

  it.each(options.flatMap((o) => o.actions.map((a) => [o.title, a.title, o, a] as const)))(
    '%s, %s: one node per map node and one line per map link',
    (_o, _a, option, action) => {
      const expected = buildSystemMap([action], baseline);
      const { container } = render(<Harness option={option} actions={[action]} />);
      expect(nodeEls(container)).toHaveLength(expected.nodeIds.length);
      expect(linkEls(container)).toHaveLength(expected.links.length);
    },
  );

  it('draws each status with its own line style, not only colour', () => {
    const { container } = render(<Harness option={bfu} actions={bfu.actions} />);
    const statuses = [...linkEls(container)].map((g) => g.getAttribute('class') ?? '');
    expect(statuses.some((c) => /new/.test(c))).toBe(true);
    expect(statuses.some((c) => /changed/.test(c))).toBe(true);
    expect(statuses.some((c) => /existing/.test(c))).toBe(true);
  });

  it('describes the map for screen readers', () => {
    render(<Harness option={bfu} actions={bfu.actions} />);
    const map = screen.getByRole('group', { name: 'System relationship map' });
    expect(map).toHaveAccessibleDescription(/14 relationships: 8 new, 1 changed, 5 from today/);
  });
});

// C15: keyboard focus order.
describe('SystemMap: keyboard', () => {
  it('visits nodes in reading order: top to bottom, then left to right', async () => {
    const user = userEvent.setup();
    render(<Harness option={bfu} actions={bfu.actions} />);
    const visited: string[] = [];
    for (let i = 0; i < 8; i++) {
      await user.tab();
      visited.push((document.activeElement as HTMLElement).getAttribute('aria-label')!);
    }
    expect(visited.map((label) => label.split(',')[0])).toEqual([
      'Technology providers',
      'Coordination platform',
      'Scania',
      'Hauliers',
      'Freight customers',
      'Energy providers',
      'Workshops',
      'Financial institutions',
    ]);
  });

  it('selects a node with Enter and clears it with Escape', async () => {
    const user = userEvent.setup();
    render(<Harness option={bfu} actions={bfu.actions} />);
    const scania = screen.getByRole('button', { name: /^Scania, actor/ });
    scania.focus();
    await user.keyboard('{Enter}');
    expect(scania).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(scania).toHaveAttribute('aria-pressed', 'false');
  });

  it('names each node with its kind and link count', () => {
    render(<Harness option={bfu} actions={bfu.actions} />);
    expect(
      screen.getByRole('button', { name: 'Coordination platform, system element, 3 links' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Scania, actor, 7 links' })).toBeInTheDocument();
  });
});

describe('SystemMap: highlighting', () => {
  it('dims what is not connected to the hovered node', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness option={bfu} actions={bfu.actions} />);
    await user.hover(screen.getByRole('button', { name: /^Technology providers/ }));
    const dimmed = [...nodeEls(container)]
      .filter((n) => /dim/.test(n.getAttribute('class') ?? ''))
      .map((n) => n.getAttribute('data-node-id'));
    expect(dimmed.sort()).toEqual(
      [
        'coordination-platform',
        'energy-providers',
        'financial-institutions',
        'freight-customers',
        'hauliers',
        'workshops',
      ].sort(),
    );
  });

  it('shows a hovered link’s sentence and the action behind it', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness option={bfu} actions={bfu.actions} />);
    const link = [...linkEls(container)].find((g) =>
      g.getAttribute('data-link-id')!.includes('pay service fees'),
    )!;
    await user.hover(link);
    const tip = container.querySelector('[class*="tooltip"]') as HTMLElement;
    expect(tip).toHaveTextContent('Hauliers pay service fees Scania');
    expect(tip).toHaveTextContent('3. Long-Term Operational Service Contracts');
  });
});

describe('SystemMap: stale hover', () => {
  it('does not stay dimmed when the hovered node leaves the map', async () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)']);
    const user = userEvent.setup();
    const { container, rerender } = render(<Harness option={bfu} actions={bfu.actions} />);
    await user.hover(screen.getByRole('button', { name: /^Technology providers/ }));
    // Untick the actions that use Technology providers: the node disappears under the pointer.
    rerender(<Harness option={bfu} actions={bfu.actions.slice(1, 2)} />);
    const dimmed = [...container.querySelectorAll('[class*="dim"]')];
    expect(dimmed).toHaveLength(0);
  });

  it('drops a hovered link that leaves, so it does not come back highlighted', async () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)']);
    const user = userEvent.setup();
    const { container, rerender } = render(<Harness option={bfu} actions={bfu.actions} />);
    const link = [...linkEls(container)].find((g) =>
      g.getAttribute('data-link-id')!.includes('pay service fees'),
    )!;
    await user.hover(link);
    rerender(<Harness option={bfu} actions={bfu.actions.slice(0, 1)} />);
    rerender(<Harness option={bfu} actions={bfu.actions} />);
    expect(container.querySelector('[class*="tooltip"]')).toBeNull();
  });
});

describe('SystemMap: animation', () => {
  it('keeps a removed link briefly for its exit animation, then drops it', async () => {
    const { container, rerender } = render(<Harness option={bfu} actions={bfu.actions} />);
    expect(linkEls(container)).toHaveLength(14);
    const fewer = bfu.actions.slice(0, 1);
    rerender(<Harness option={bfu} actions={fewer} />);
    const leaving = [...linkEls(container)].filter((g) =>
      /leaving/.test(g.getAttribute('class') ?? ''),
    );
    expect(leaving.length).toBeGreaterThan(0);
    await waitFor(() => expect(linkEls(container)).toHaveLength(8));
  });

  it('removes links at once when reduced motion is set', () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)']);
    const { container, rerender } = render(<Harness option={bfu} actions={bfu.actions} />);
    rerender(<Harness option={bfu} actions={bfu.actions.slice(0, 1)} />);
    expect(linkEls(container)).toHaveLength(8);
  });
});

describe('SystemMapView', () => {
  it('opens on the map on wide screens, with the key', () => {
    mockMatchMedia([]);
    render(<SystemMapView option={bfu} actions={bfu.actions} />);
    expect(screen.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('list', { name: 'Map key' })).toBeInTheDocument();
  });

  it('opens on the list on narrow screens, and the map is one tap away (C13)', async () => {
    mockMatchMedia([NARROW]);
    const user = userEvent.setup();
    render(<SystemMapView option={bfu} actions={bfu.actions} />);
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('group', { name: 'System relationship map' })).toBeNull();
    expect(screen.getByRole('region', { name: /New/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Map' }));
    expect(screen.getByRole('group', { name: 'System relationship map' })).toBeInTheDocument();
  });

  it('shows the selected actor’s role in each chosen action', async () => {
    mockMatchMedia([]);
    const user = userEvent.setup();
    render(<SystemMapView option={bfu} actions={bfu.actions} />);
    await user.click(screen.getByRole('button', { name: /^Hauliers, actor/ }));
    const panel = screen.getByRole('region', { name: 'About Hauliers' });
    expect(panel).toHaveTextContent('Use the services and share operating data.');
    expect(panel).toHaveTextContent('Pay for service and performance over time.');
  });

  it('says so when a selected node has no role in the chosen actions', async () => {
    mockMatchMedia([]);
    const user = userEvent.setup();
    render(<SystemMapView option={bfu} actions={bfu.actions} />);
    await user.click(screen.getByRole('button', { name: /^Workshops, actor/ }));
    expect(screen.getByRole('region', { name: 'About Workshops' })).toHaveTextContent(
      'No role in the chosen actions',
    );
  });

  it('forgets the selection when the node leaves the map', async () => {
    mockMatchMedia(['(prefers-reduced-motion: reduce)']);
    const user = userEvent.setup();
    const { rerender } = render(<SystemMapView option={bfu} actions={bfu.actions} />);
    await user.click(screen.getByRole('button', { name: /^Technology providers/ }));
    expect(screen.getByRole('region', { name: 'About Technology providers' })).toBeVisible();
    act(() => rerender(<SystemMapView option={bfu} actions={bfu.actions.slice(1, 2)} />));
    expect(screen.queryByRole('region', { name: 'About Technology providers' })).toBeNull();
  });
});

describe('RelationshipList', () => {
  it('groups every link by status, with the action number on each', async () => {
    mockMatchMedia([]);
    const user = userEvent.setup();
    render(<SystemMapView option={bfu} actions={bfu.actions} />);
    await user.click(screen.getByRole('button', { name: 'List' }));
    const newGroup = screen.getByRole('region', { name: /New/ });
    expect(within(newGroup).getAllByRole('listitem')).toHaveLength(8);
    const changed = screen.getByRole('region', { name: /Changed/ });
    expect(changed).toHaveTextContent('was “sells trucks to”');
    expect(
      within(screen.getByRole('region', { name: /Today/ })).getAllByRole('listitem'),
    ).toHaveLength(5);
  });
});
