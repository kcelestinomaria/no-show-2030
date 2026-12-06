import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import type { Decision } from './Drive';
import { buildContext } from '../../model';
import { Scorecard, toRunLog } from './Scorecard';
import { buildTown } from './town';

const option = options[0];
const town = buildTown(option);
const answers = (yes: (i: number) => boolean): Decision[] =>
  town.missions.map((m, i) => ({
    n: i + 1,
    decider: m.decider,
    from: m.from,
    label: m.label,
    to: m.to,
    kind: m.status,
    outcome: yes(i) ? 'showed-up' : 'no-show',
    why: '',
  }));

describe('Scorecard', () => {
  it('turns the room log into a model log, one decision per mission in order', () => {
    const run = toRunLog(
      option,
      town,
      answers((i) => i !== 1),
    );
    expect(run.decisions.map((d) => d.rel)).toEqual(town.missions.map((m) => m.id));
    expect(run.decisions[1].showedUp).toBe(false);
  });

  it('shows profit, planet and one number', () => {
    render(<Scorecard option={option} town={town} log={answers(() => true)} />);
    expect(screen.getByText('Profit')).toBeInTheDocument();
    expect(screen.getByText('Planet')).toBeInTheDocument();
    expect(screen.getByText(/out of 100/)).toBeInTheDocument();
  });

  it('scores a room where nobody showed up as zero', () => {
    render(<Scorecard option={option} town={town} log={answers(() => false)} />);
    expect(screen.getByText(/out of 100/).closest('p')?.textContent).toMatch(/^0\s/);
  });
});

describe.each(options)('the model and the town agree in $id', (o) => {
  it('has the same deliveries, in the same order, with the same deciders', () => {
    const t = buildTown(o);
    const ctx = buildContext(o);
    expect(ctx.relations.map((r) => [r.id, r.decider])).toEqual(
      t.missions.map((m) => [m.id, m.decider]),
    );
  });
});
