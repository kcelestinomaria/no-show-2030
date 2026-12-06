import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { options } from '../../content/options';
import { fairShare, DEFAULTS, trustAfter } from '../../model';
import { AskPanel } from './Drive';
import { building, newGame, REACH } from './engine';
import { formatClock, onRoad, roundClockSeconds } from './rules';
import { buildTown } from './town';

const town = buildTown(options[0]);
const mission = town.missions.find((m) => m.decider !== 'scania')!;
const t0 = performance.now();

describe('round clock', () => {
  it('is 25 seconds a delivery, rounded to 15', () => {
    expect(roundClockSeconds(9)).toBe(225);
    expect(roundClockSeconds(12)).toBe(300);
    expect(roundClockSeconds(15)).toBe(375);
    expect(roundClockSeconds(18)).toBe(450);
    expect(formatClock(375)).toBe('6:15');
    expect(formatClock(59.2)).toBe('1:00');
  });
});

describe('onRoad', () => {
  it('counts the spawn point and every pickup and drop-off spot as on the road', () => {
    const start = newGame(town, 'room').truck;
    expect(onRoad(town, start.x, start.y)).toBe(true);
    for (const b of town.buildings) expect(onRoad(town, b.x, b.y + REACH - 10)).toBe(true);
  });

  it('is true along every road and false on most of the open grass', () => {
    for (const r of town.roads) {
      const a = building(town, r.a);
      const b = building(town, r.b);
      for (const t of [0.25, 0.5, 0.75]) {
        expect(onRoad(town, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)).toBe(true);
      }
    }
    let grass = 0;
    let total = 0;
    for (let x = 0; x < town.width; x += 100) {
      for (let y = 0; y < town.height; y += 100) {
        total += 1;
        if (!onRoad(town, x, y)) grass += 1;
      }
    }
    expect(grass / total).toBeGreaterThan(0.5);
    expect(onRoad(town, 5, 5)).toBe(false);
  });
});

describe('bot trust', () => {
  it('starts at the starting trust and rises with fair, quick, kept deals', () => {
    expect(trustAfter([])).toBe(DEFAULTS.trustStart);
    const fair = [
      { rel: 'a', decider: 'x', showedUp: true, share: fairShare(DEFAULTS), seconds: 3 },
    ];
    const greedy = [{ rel: 'a', decider: 'x', showedUp: true, share: 0.95, seconds: 40 }];
    expect(trustAfter(fair)).toBeGreaterThan(trustAfter(greedy));
  });
});

function Harness({ bots, commit }: { bots: boolean; commit: Mock }) {
  const [ask, setAsk] = useState<Parameters<typeof AskPanel>[0]['ask']>({
    phase: 'offer',
    mission,
    t0,
  });
  return (
    <AskPanel
      town={town}
      ask={ask}
      setAsk={setAsk}
      commit={commit as unknown as Parameters<typeof AskPanel>[0]['commit']}
      bots={bots}
      history={() => []}
    />
  );
}

describe('the negotiation panel', () => {
  it('asks Scania for an offer first, then the company to answer', async () => {
    const user = userEvent.setup();
    const commit = vi.fn();
    render(<Harness bots={false} commit={commit} />);
    expect(screen.getByText(/What does Scania offer/)).toBeInTheDocument();
    expect(screen.getByText(/Scania keeps/)).toHaveTextContent('50%');
    await user.click(screen.getByRole('button', { name: 'Make the offer' }));
    expect(screen.getByText(/will you show up\?/)).toBeInTheDocument();
    expect(screen.getByText(/Scania asks to keep 50%/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Show up/ }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(commit).toHaveBeenCalled();
    const [, outcome, , , deal] = commit.mock.calls[0];
    expect(outcome).toBe('showed-up');
    expect(deal.share).toBe(0.5);
    expect(typeof deal.seconds).toBe('number');
  });

  it('lets a bot say yes to a fair offer on its own', async () => {
    const user = userEvent.setup();
    const commit = vi.fn();
    render(<Harness bots commit={commit} />);
    await user.click(screen.getByRole('button', { name: 'Make the offer' }));
    expect(commit).toHaveBeenCalledOnce();
    expect(commit.mock.calls[0][1]).toBe('showed-up');
    expect(commit.mock.calls[0][4]).toMatchObject({ bot: true, share: 0.5 });
  });

  it('makes a bot counter a greedy offer, and Scania can take it or walk away', async () => {
    const user = userEvent.setup();
    const commit = vi.fn();
    render(<Harness bots commit={commit} />);
    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '90' } });
    await user.click(screen.getByRole('button', { name: 'Make the offer' }));
    expect(commit).not.toHaveBeenCalled();
    expect(screen.getByText(/says: too much/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Take it/ }));
    expect(commit.mock.calls[0][1]).toBe('showed-up');
    expect(commit.mock.calls[0][4].share).toBeCloseTo(fairShare(DEFAULTS), 5);
  });
});
