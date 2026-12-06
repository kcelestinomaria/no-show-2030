import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { options } from '../../content/options';
import { buildContext } from '../../model';
import type { Decision, DriveResult } from './Drive';
import { newGame } from './engine';
import { Scorecard, toRunLog } from './Scorecard';
import { buildTown } from './town';

const option = options[0];
const town = buildTown(option);

const decision = (i: number, yes: boolean, extra: Partial<Decision> = {}): Decision => {
  const m = town.missions[i];
  return {
    n: i + 1,
    rel: m.id,
    decider: m.decider,
    from: m.from,
    label: m.label,
    to: m.to,
    kind: m.status,
    outcome: yes ? 'showed-up' : 'no-show',
    why: '',
    ...extra,
  };
};

const result = (
  yes: (i: number) => boolean,
  more: Partial<DriveResult> = {},
  extra: (i: number) => Partial<Decision> = () => ({}),
): DriveResult => ({
  stars: 0,
  state: newGame(town, 'room'),
  log: town.missions.map((_, i) => decision(i, yes(i), extra(i))),
  infractions: [],
  bots: false,
  ...more,
});

describe('Scorecard', () => {
  it('turns the room result into a model log, one decision per answered mission', () => {
    const run = toRunLog(
      option,
      result((i) => i !== 1, { clock: { allowedS: 225, usedS: 100 } }),
    );
    expect(run.decisions.map((d) => d.rel)).toEqual(town.missions.map((m) => m.id));
    expect(run.decisions[1].showedUp).toBe(false);
    expect(run.clock).toEqual({ allowedS: 225, usedS: 100 });
  });

  it('keeps the offered share, the answer time and the fines', () => {
    const r = result(
      () => true,
      { infractions: [{ kind: 'grass', at: 5 }] },
      () => ({ share: 0.6, seconds: 12 }),
    );
    const run = toRunLog(option, r);
    expect(run.decisions[0]).toMatchObject({ share: 0.6, seconds: 12 });
    expect(run.infractions).toHaveLength(1);
  });

  it('shows profit, planet and one number', () => {
    render(<Scorecard option={option} result={result(() => true)} />);
    expect(screen.getByText('Profit')).toBeInTheDocument();
    expect(screen.getByText('Planet')).toBeInTheDocument();
    expect(screen.getByText(/^out of 100$/)).toBeInTheDocument();
  });

  it('scores a room where nobody showed up as zero', () => {
    render(<Scorecard option={option} result={result(() => false)} />);
    expect(screen.getByText(/^out of 100$/).closest('p')?.textContent).toMatch(/^0\s/);
  });

  it('shows awards, and fines only when there are some', () => {
    const { rerender } = render(<Scorecard option={option} result={result(() => true)} />);
    expect(screen.getByText(/Clean Driver/)).toBeInTheDocument();
    expect(screen.queryByText(/fine/)).not.toBeInTheDocument();
    rerender(
      <Scorecard
        option={option}
        result={result(() => true, { infractions: [{ kind: 'collision', at: 1 }] })}
      />,
    );
    expect(screen.queryByText(/Clean Driver/)).not.toBeInTheDocument();
    expect(screen.getByText(/1 fine took/)).toBeInTheDocument();
  });

  it('rewards fair offers: Fair Dealer shows when offers were priced', () => {
    render(
      <Scorecard
        option={option}
        result={result(
          () => true,
          {},
          () => ({ share: 0.5, seconds: 5 }),
        )}
      />,
    );
    expect(screen.getByText(/Fair Dealer/)).toBeInTheDocument();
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
