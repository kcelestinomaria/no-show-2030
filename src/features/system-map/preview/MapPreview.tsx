import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { baseline } from '../../../content/baseline';
import { options } from '../../../content/options';
import { buildSystemMap } from '../../../domain/selectors';
import { actionSubsets } from '../combinations';
import { findLayoutIssues, layoutMap } from '../geometry';
import { SystemMapView } from '../SystemMapView';
import styles from './MapPreview.module.css';

/**
 * Dev-only page for building and checking the map (C5, C14). Pick any strategy and
 * set of actions, and see the layout checks for all 28 combinations at once.
 */
export function MapPreview() {
  const [optionId, setOptionId] = useState(options[0].id);
  const option = options.find((o) => o.id === optionId)!;
  const [chosen, setChosen] = useState<string[]>(() => option.actions.map((a) => a.id));
  const [theme, setTheme] = useState<'auto' | 'light' | 'dark'>('auto');
  const actions = useMemo(
    () => option.actions.filter((a) => chosen.includes(a.id)),
    [option, chosen],
  );

  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  const pickOption = (id: string) => {
    setOptionId(id);
    setChosen(options.find((o) => o.id === id)!.actions.map((a) => a.id));
  };
  const toggle = (id: string) =>
    setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>Map preview</h1>
        <p className={styles.note}>Dev only. Not in the production build.</p>
      </header>

      <div className={styles.controls}>
        <label>
          Strategy{' '}
          <select value={optionId} onChange={(e) => pickOption(e.target.value)}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={styles.actions}>
          <legend>Actions</legend>
          {option.actions.map((a, i) => (
            <label key={a.id}>
              <input
                type="checkbox"
                checked={chosen.includes(a.id)}
                onChange={() => toggle(a.id)}
              />{' '}
              {i + 1}. {a.title}
            </label>
          ))}
        </fieldset>
        <label>
          Theme{' '}
          <select value={theme} onChange={(e) => setTheme(e.target.value as typeof theme)}>
            <option value="auto">Auto</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </div>

      <MeasuredCheck key={`${optionId}:${chosen.join()}`}>
        <SystemMapView option={option} actions={actions} />
      </MeasuredCheck>

      <AllCombinations />
    </main>
  );
}

/**
 * Measures the rendered map in the browser: every node name and label must fit in
 * the box the layout reserved for it. This checks the text-width estimate in
 * geometry.ts against the real font, which the unit tests cannot do.
 */
function MeasuredCheck({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [problems, setProblems] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      const root = ref.current;
      if (!root || cancelled) return;
      const found: string[] = [];
      root.querySelectorAll<SVGGElement>('[data-node-id]').forEach((g) => {
        const shape = g.querySelector<SVGGraphicsElement>('rect, path');
        const text = g.querySelector<SVGTextElement>('text');
        if (shape && text && text.getBBox().width > shape.getBBox().width - 8) {
          found.push(`Node text too wide: ${g.dataset.nodeId}`);
        }
      });
      root.querySelectorAll('svg g').forEach((g) => {
        const rect = g.querySelector(':scope > rect');
        const text = g.querySelector(':scope > text');
        if (!rect || !text || g.hasAttribute('data-node-id')) return;
        const rectBox = (rect as SVGGraphicsElement).getBBox();
        const textBox = (text as SVGGraphicsElement).getBBox();
        if (textBox.x + textBox.width > rectBox.x + rectBox.width - 2) {
          found.push(`Label text too wide: “${text.textContent}”`);
        }
      });
      setProblems(found);
    };
    // Wait for web fonts, then for entry animations to settle.
    void document.fonts.ready.then(() => setTimeout(run, 500));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className={styles.stage}>
      <div ref={ref}>{children}</div>
      <p className={styles.result} data-ok={problems?.length === 0}>
        {problems === null
          ? 'Measuring…'
          : problems.length === 0
            ? 'Measured: all text fits its box.'
            : problems.join(' · ')}
      </p>
    </section>
  );
}

function AllCombinations() {
  const rows = useMemo(
    () =>
      options.flatMap((option) => {
        const frame = buildSystemMap(option.actions, baseline);
        return actionSubsets(option).map((subset) => {
          const g = layoutMap(option.id, buildSystemMap(subset, baseline), frame);
          return {
            key: `${option.id}:${subset.map((a) => a.id).join('+')}`,
            option: option.title,
            actions: subset.map((a) => option.actions.indexOf(a) + 1).join(' + '),
            nodes: g.nodes.length,
            links: g.links.length,
            hidden: g.links.length - g.labels.length,
            issues: findLayoutIssues(g),
          };
        });
      }),
    [],
  );
  const failing = rows.filter((r) => r.issues.length > 0).length;
  return (
    <section>
      <h2 className={styles.h2}>
        All {rows.length} combinations: {failing === 0 ? 'no overlaps' : `${failing} with issues`}
      </h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Strategy</th>
            <th>Actions</th>
            <th>Nodes</th>
            <th>Links</th>
            <th>Labels on hover</th>
            <th>Issues</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} data-ok={r.issues.length === 0}>
              <td>{r.option}</td>
              <td>{r.actions}</td>
              <td>{r.nodes}</td>
              <td>{r.links}</td>
              <td>{r.hidden}</td>
              <td>
                {r.issues.length === 0
                  ? '—'
                  : r.issues.map((i) => `${i.kind}: ${i.ids.join(' / ')}`).join('; ')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
