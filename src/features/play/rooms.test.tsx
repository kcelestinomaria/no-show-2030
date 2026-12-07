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
import type { LiveRoom } from '../../lib/live';
import { normaliseCode, RoomError } from '../../lib/rooms';
import { driverLink, sendAnswer } from './liveGame';
import { localNotifier, localRooms, memoryStore } from './rooms/local';
import { localLive, memoryTransports, screenCode, screenLive } from './rooms/localLive';
import { getPlayer, setPlayerName } from './rooms/player';
import { ParChart, profileOf, Radar, TensionGauge } from './ScoreVisuals';
import { buildTown } from './town';

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const alice = { id: 'a', nickname: 'Alice' };
const bob = { id: 'b', nickname: 'Bob' };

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

describe('codes', () => {
  it('six characters for a room, four letters for a one-screen big screen', () => {
    for (let i = 0; i < 50; i++) expect(screenCode()).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(normaliseCode(' ab-c d2 ')).toBe('ABCD2');
  });
});

describe('the local rooms (Luke’s rooms API, in this browser)', () => {
  const seats = seatsForOption(options[0].id);
  const pair = (now: () => number = () => 1000) => {
    const store = memoryStore();
    const notify = localNotifier();
    return {
      a: localRooms(alice, store, now, notify),
      b: localRooms(bob, store, now, notify),
    };
  };
  const code = (p: Promise<unknown>) =>
    p.then(
      () => 'ok',
      (e: unknown) => (e instanceof RoomError ? e.code : 'other'),
    );

  it('creates a room, lists it, and finds it by code', async () => {
    const { a, b } = pair();
    const room = await a.createRoom(options[0].id);
    expect(room.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(room.seats).toHaveLength(4);
    expect(await b.listOpenRooms()).toHaveLength(1);
    expect((await b.findRoom(room.code.toLowerCase())).hostName).toBe('Alice');
    expect(await code(b.findRoom('ZZZZZZ'))).toBe('not-found');
    expect(await code(localRooms(null, memoryStore()).listOpenRooms())).toBe('signed-out');
  });

  it('gives a seat to one person only, and moves a player rather than giving two', async () => {
    const { a, b } = pair();
    const room = await a.createRoom(options[0].id);
    await a.claimSeat(room.id, 'scania');
    expect(await code(b.claimSeat(room.id, 'scania'))).toBe('seat-taken');
    expect(await code(b.claimSeat(room.id, 'nobody'))).toBe('unknown-seat');
    await b.claimSeat(room.id, seats[1]);
    const moved = await b.claimSeat(room.id, seats[2]);
    expect(moved.seats.filter((x) => x.playerId === 'b').map((x) => x.key)).toEqual([seats[2]]);
  });

  it('starts only for the host, and then takes nobody new', async () => {
    const { a, b } = pair();
    const room = await a.createRoom(options[0].id);
    expect(await code(b.startRoom(room.id))).toBe('not-host');
    const { runId } = await a.startRoom(room.id, 300);
    expect(runId).toMatch(/^local-/);
    expect(await b.listOpenRooms()).toHaveLength(0);
    expect(await code(b.claimSeat(room.id, seats[1]))).toBe('not-open');
    await a.endRoom(room.id);
    expect((await b.getRoom(room.id)).status).toBe('finished');
  });

  it('caps a host at three rooms, and cleans up rooms nobody used', async () => {
    let now = 0;
    const { a } = pair(() => now);
    for (let i = 0; i < 3; i++) await a.createRoom(options[0].id);
    expect(await code(a.createRoom(options[0].id))).toBe('too-many-rooms');
    now = 4 * 60 * 60 * 1000;
    expect(await a.listOpenRooms()).toHaveLength(0);
  });

  it('tells watchers about changes, and finds your room again after a reload', async () => {
    const { a, b } = pair();
    const room = await a.createRoom(options[0].id);
    const seen = vi.fn();
    const stop = a.watchRoom(room.id, seen);
    await b.claimSeat(room.id, seats[1]);
    expect(seen).toHaveBeenLastCalledWith(
      expect.objectContaining({
        seats: expect.arrayContaining([expect.objectContaining({ nickname: 'Bob' })]),
      }),
    );
    expect((await b.myRoom())?.id).toBe(room.id);
    stop();
  });
});

describe('the live channel without a backend', () => {
  const town0 = buildTown(options[0]);
  const join = (net: ReturnType<typeof memoryTransports>, id: string, seat: string | null) =>
    localLive({ roomId: 'r', hostId: 'host', me: { id, nickname: id, seat } }, net());

  it('only takes the game from the host, and answers a late screen with the game so far', async () => {
    const net = memoryTransports();
    const host = join(net, 'host', 'scania');
    const states = vi.fn();
    const sneaky = join(net, 'sneaky', 'hauliers');
    const link = driverLink({
      live: host,
      roomId: 'r',
      presentCode: 'ABC234',
      runId: null,
      client: null,
      seatOf: () => 'bot',
    });
    const part = {
      optionId: options[0].id,
      state: newGame(town0, 'room'),
      log: [],
      infractions: [],
      ask: null,
      finished: false,
      bots: true,
    };
    link.publish(part);
    const watcher: LiveRoom = join(net, 'watcher', null);
    watcher.on('state', states);
    sneaky.send({ type: 'state', state: { fake: true } });
    await Promise.resolve();
    await Promise.resolve();
    // Both late screens asked for a sync; the fake state from a non-host never arrives.
    expect(states).toHaveBeenCalled();
    for (const [m] of states.mock.calls) {
      expect(m.from).toBe('host');
      expect(m.state).toMatchObject({ roomId: 'r', seq: 1 });
    }
  });

  it('carries a company’s answer, counter and reason to the driver', () => {
    const net = memoryTransports();
    const host = join(net, 'host', 'scania');
    const company = join(net, 'c', 'hauliers');
    const got = vi.fn();
    driverLink({
      live: host,
      roomId: 'r',
      presentCode: 'X',
      runId: null,
      client: null,
      seatOf: () => 'remote',
    }).onAnswer(got);
    sendAnswer(company, 'hauliers', {
      rel: 'm1',
      kind: 'counter',
      counter: 0.3,
      why: 'Fairer',
      fade: false,
    });
    expect(got).toHaveBeenCalledWith({
      rel: 'm1',
      kind: 'counter',
      counter: 0.3,
      why: 'Fairer',
      fade: false,
    });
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
  it('opens a big screen or a room from the address', () => {
    expect(screenFromHash('#present=abcd')).toEqual({ name: 'present', code: 'ABCD' });
    expect(screenFromHash('#present=abc234')).toEqual({ name: 'present', code: 'ABC234' });
    expect(screenFromHash('#join=abc234')).toEqual({ name: 'rooms', code: 'ABC234' });
    expect(screenFromHash('#join=WXYZ')).toEqual({ name: 'start' });
    expect(screenFromHash('#nonsense')).toEqual({ name: 'start' });
  });
});

describe('the lobby', () => {
  it('creates a room with the host in the driver’s seat, ready to start', async () => {
    const user = userEvent.setup();
    render(<PlayApp />);
    await user.click(screen.getByRole('button', { name: /Rooms/ }));
    await user.click(screen.getByRole('button', { name: /New room/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Pick a name/);
    await user.type(screen.getByRole('textbox', { name: /nickname/i }), 'Sam');
    await user.click(screen.getByRole('button', { name: /New room/ }));
    await user.click(screen.getByRole('button', { name: new RegExp(options[0].title) }));
    expect(await screen.findByText('Room code')).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /Scania.*You drive/, pressed: true }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /bot for now/ })).toHaveLength(3);
    expect(screen.getByRole('button', { name: /Start \(1 person\)/ })).toBeEnabled();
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
  it('waits for a round, then shows the live score and what was decided', async () => {
    render(<Presenter code="ABCD" me={{ id: 'v', nickname: 'Big screen' }} />);
    expect(screen.getByText('ABCD')).toBeInTheDocument();
    const host = localLive(screenLive('ABCD', 'scania'));
    const state = newGame(town, 'room');
    const snap: Snapshot = {
      roomId: 'local-ABCD',
      runId: null,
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
    act(() => host.send({ type: 'state', state: snap }));
    expect(await screen.findByText(options[0].title)).toBeInTheDocument();
    expect(screen.getByText(/Scania is making .* an offer/)).toBeInTheDocument();
    expect(screen.getByText(/“Too greedy”/)).toBeInTheDocument();
    expect(screen.getByText('Score')).toBeInTheDocument();
    host.close();
  });
});
