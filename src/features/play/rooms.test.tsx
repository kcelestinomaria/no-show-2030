import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { options } from '../../content/options';
import { buildContext, scoreRun, type Score } from '../../model';
import { newGame } from './engine';
import type { Snapshot } from './live';
import { seatsForOption } from './Lobby';
import { AskPanel, mood, type Ask } from './Negotiation';
import { PlayApp, screenFromHash } from './PlayApp';
import { Presenter } from './Presenter';
import { placeOf, ranked, readRuns, saveRun } from './rooms/leaderboard';
import { createLocalRooms, memoryStore, rooms } from './rooms/local';
import { getPlayer, setPlayerName } from './rooms/player';
import { makeCode, normaliseCode } from './rooms/service';
import { ParChart, profileOf, Radar, TensionGauge } from './ScoreVisuals';
import { buildTown } from './town';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const alice = { id: 'a', name: 'Alice' };
const bob = { id: 'b', name: 'Bob' };

describe('seats', () => {
  it('match the plan: 4, 6, 6 and 8 seats, Scania first', () => {
    const counts = Object.fromEntries(options.map((o) => [o.id, seatsForOption(o.id).length]));
    expect(counts).toEqual({
      'better-freight-utilisation': 4,
      'multimodal-logistics': 6,
      'flexible-freight-demand': 6,
      'circular-vehicle-lifecycle': 8,
    });
    for (const o of options) expect(seatsForOption(o.id)[0]).toBe('scania');
  });
});

describe('players', () => {
  it('keep one id per tab, and a nickname that can hold a space', () => {
    const id = getPlayer().id;
    expect(getPlayer().id).toBe(id);
    expect(setPlayerName('Sam ').name).toBe('Sam ');
    expect(setPlayerName('Sam Lee').name).toBe('Sam Lee');
    expect(getPlayer()).toEqual({ id, name: 'Sam Lee' });
    window.sessionStorage.clear();
    expect(getPlayer().id).not.toBe(id);
  });
});

describe('room codes', () => {
  it('are four letters that are easy to read out loud', () => {
    for (let i = 0; i < 50; i++) expect(makeCode()).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(normaliseCode(' ab-cd9e ')).toBe('ABCD');
  });
});

describe('the local room service', () => {
  const svc = () => createLocalRooms(memoryStore(), () => 1000);
  const seats = seatsForOption(options[0].id);

  it('creates a room, lists it, and finds it by code', async () => {
    const s = svc();
    const room = await s.create(options[0].id, seats, alice);
    expect(room.seats).toHaveLength(4);
    expect(await s.list()).toHaveLength(1);
    expect((await s.get(room.code))?.hostName).toBe('Alice');
    expect(await s.get('ZZZZ')).toBeNull();
  });

  it('gives a seat to one person only', async () => {
    const s = svc();
    const room = await s.create(options[0].id, seats, alice);
    expect((await s.claimSeat(room.code, 'scania', alice)).ok).toBe(true);
    expect(await s.claimSeat(room.code, 'scania', bob)).toEqual({ ok: false, reason: 'taken' });
    expect(await s.claimSeat(room.code, 'nobody', bob)).toEqual({ ok: false, reason: 'no-seat' });
  });

  it('moves a player who picks another seat, so nobody holds two', async () => {
    const s = svc();
    const room = await s.create(options[0].id, seats, alice);
    await s.claimSeat(room.code, 'scania', alice);
    const r = await s.claimSeat(room.code, seats[1], alice);
    expect(r.ok && r.room.seats.filter((x) => x.playerId === 'a').map((x) => x.actorId)).toEqual([
      seats[1],
    ]);
  });

  it('starts only for the host, and only with a driver', async () => {
    const s = svc();
    const room = await s.create(options[0].id, seats, alice);
    expect(await s.start(room.code, 'a')).toBeNull();
    await s.claimSeat(room.code, 'scania', bob);
    expect(await s.start(room.code, 'b')).toBeNull();
    expect((await s.start(room.code, 'a'))?.status).toBe('playing');
    expect(await s.list()).toHaveLength(0);
    expect(await s.claimSeat(room.code, seats[1], alice)).toEqual({
      ok: false,
      reason: 'started',
    });
  });

  it('cleans up rooms nobody used for hours', async () => {
    let now = 0;
    const s = createLocalRooms(memoryStore(), () => now);
    await s.create(options[0].id, seats, alice);
    now = 4 * 60 * 60 * 1000;
    expect(await s.list()).toHaveLength(0);
  });

  it('tells watchers about changes, snapshots and answers', async () => {
    const s = svc();
    const room = await s.create(options[0].id, seats, alice);
    const seen = vi.fn();
    const answers = vi.fn();
    const stop = s.watch(room.code, seen);
    s.watchAnswers(room.code, answers);
    await s.claimSeat(room.code, 'scania', alice);
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ code: room.code }));
    s.answer(room.code, { rel: 'x', kind: 'yes', why: '', fade: false });
    expect(answers).toHaveBeenCalledWith(expect.objectContaining({ rel: 'x' }));
    stop();
  });
});

describe('the leaderboard', () => {
  it('ranks by par, saves each run once, and filters by town', () => {
    const base = { modelVersion: 'x', at: 1, rdi: 0, team: 't' };
    saveRun({ ...base, id: '1', optionId: 'a', parShare: 0.4 });
    saveRun({ ...base, id: '2', optionId: 'a', parShare: 0.9 });
    saveRun({ ...base, id: '2', optionId: 'a', parShare: 0.1 });
    saveRun({ ...base, id: '3', optionId: 'b', parShare: 1 });
    const runs = readRuns();
    expect(runs).toHaveLength(3);
    expect(ranked(runs, 'a').map((r) => r.id)).toEqual(['2', '1']);
    expect(placeOf(runs, '1', 'a')).toBe(2);
    expect(placeOf(runs, '1')).toBe(3);
  });
});

describe('links', () => {
  it('opens a big screen or a lobby from the address', () => {
    expect(screenFromHash('#present=abcd')).toEqual({ name: 'present', code: 'ABCD' });
    expect(screenFromHash('#join=WXYZ')).toEqual({ name: 'rooms', code: 'WXYZ' });
    setPlayerName('Sam');
    expect(screenFromHash('#join=WXYZ')).toEqual({ name: 'lobby', code: 'WXYZ' });
    expect(screenFromHash('#nonsense')).toEqual({ name: 'start' });
  });
});

describe('the lobby', () => {
  it('creates a room, shows its seats, and lets the host take the driver’s seat', async () => {
    const user = userEvent.setup();
    render(<PlayApp />);
    await user.click(screen.getByRole('button', { name: /Rooms/ }));
    await user.click(screen.getByRole('button', { name: /New room/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(/nickname/);
    await user.type(screen.getByRole('textbox', { name: /nickname/i }), 'Sam');
    await user.click(screen.getByRole('button', { name: /New room/ }));
    await user.click(screen.getByRole('button', { name: new RegExp(options[0].title) }));
    expect(await screen.findByText('Room code')).toBeInTheDocument();
    const seatButtons = screen.getAllByRole('button', { pressed: false });
    expect(seatButtons.length).toBeGreaterThanOrEqual(4);
    const start = screen.getByRole('button', { name: /Start/ });
    expect(start).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Scania/ }));
    expect(
      await screen.findByRole('button', { name: /Scania/, pressed: true }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start/ })).toBeEnabled();
  });
});

const town = buildTown(options[0]);
const mission = town.missions.find((m) => m.decider !== 'scania')!;

function Harness({ who, commit }: { who: 'here' | 'remote'; commit: () => void }) {
  const [ask, setAsk] = useState<Ask>({ phase: 'offer', mission, t0: 0 });
  return (
    <AskPanel
      town={town}
      ask={ask}
      setAsk={setAsk}
      commit={commit}
      who={who}
      history={() => []}
      now={() => 4}
      shotLeft={12}
    />
  );
}

describe('the negotiation (N21)', () => {
  it('shows how an offer is likely to land, as one face', async () => {
    expect(mood(0.9).face).toBe('😊');
    expect(mood(0.5).face).toBe('😐');
    expect(mood(0.1).face).toBe('😠');
    render(<Harness who="here" commit={vi.fn()} />);
    expect(screen.getByText(/Likely yes|Could go either way|Likely no/)).toBeInTheDocument();
    expect(screen.getByText(/12s to decide/)).toBeInTheDocument();
  });

  it('lets a person counter, and Scania take the counter', async () => {
    const user = userEvent.setup();
    const commit = vi.fn();
    render(<Harness who="here" commit={commit} />);
    await user.click(screen.getByRole('button', { name: 'Make the offer' }));
    await user.click(screen.getByRole('button', { name: /Counter/ }));
    await user.click(screen.getByRole('button', { name: 'Send the counter' }));
    expect(screen.getByText(/says: too much/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Take it/ }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    if (mission.replaces) await user.click(screen.getByRole('button', { name: /Keep it/ }));
    const [, outcome, , , deal] = commit.mock.calls[0];
    expect(outcome).toBe('showed-up');
    expect(deal.seconds).toBe(4);
    expect(deal.bot).toBeUndefined();
  });

  it('waits for a company on its own screen, and can answer here instead', async () => {
    const user = userEvent.setup();
    render(<Harness who="remote" commit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Make the offer' }));
    expect(screen.getByText(/Waiting for/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Answer here instead' }));
    expect(screen.getByText(/will you show up\?/)).toBeInTheDocument();
  });
});

describe('the scorecard pictures (N23)', () => {
  const option = options[0];
  const ctx = buildContext(option);
  const score: Score = scoreRun(ctx, {
    optionId: option.id,
    decisions: ctx.relations.map((r) => ({
      rel: r.id,
      decider: r.decider,
      showedUp: true,
      share: 0.5,
      seconds: 5,
    })),
    infractions: [],
  });

  it('turns the score into six sides between 0 and 1', () => {
    const p = profileOf(score);
    expect(p).toHaveLength(6);
    for (const side of p) {
      expect(side.value).toBeGreaterThanOrEqual(0);
      expect(side.value).toBeLessThanOrEqual(1);
    }
    expect(p.find((x) => x.key === 'showed')?.value).toBe(1);
  });

  it('says in words which side is ahead', () => {
    const { rerender } = render(<TensionGauge profit={0.7} planet={0.4} />);
    expect(screen.getByText('Profit is 30 points ahead of planet.')).toBeInTheDocument();
    rerender(<TensionGauge profit={0.5} planet={0.52} />);
    expect(screen.getByText('Profit and planet are in balance.')).toBeInTheDocument();
  });

  it('has a text version of every picture', () => {
    render(
      <>
        <ParChart rdi={40} par={80} low={30} high={50} />
        <Radar profile={profileOf(score)} />
      </>,
    );
    expect(screen.getByRole('img', { name: /Score 40, likely 30 to 50.*80/ })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
});

describe('the big screen (N22)', () => {
  it('waits for a room, then shows the live score and what was decided', async () => {
    render(<Presenter code="ABCD" />);
    expect(screen.getByText('ABCD')).toBeInTheDocument();
    const state = newGame(town, 'room');
    const snap: Snapshot = {
      code: 'ABCD',
      optionId: options[0].id,
      seq: 1,
      state,
      log: [
        {
          n: 1,
          rel: mission.id,
          decider: 'Hauliers',
          from: 'A',
          to: 'B',
          label: mission.label,
          kind: mission.status,
          outcome: 'no-show',
          why: 'Too greedy',
        },
      ],
      infractions: [],
      ask: { rel: mission.id, decider: mission.decider, phase: 'offer' },
      finished: false,
      bots: true,
    };
    act(() => rooms().publish('ABCD', snap));
    expect(await screen.findByText(options[0].title)).toBeInTheDocument();
    expect(screen.getByText(/Scania is making .* an offer/)).toBeInTheDocument();
    expect(screen.getByText(/“Too greedy”/)).toBeInTheDocument();
    expect(screen.getByText('Score')).toBeInTheDocument();
  });
});
