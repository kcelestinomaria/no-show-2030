import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { systemNodes } from '../../content/actors';
import { options } from '../../content/options';
import { baseline } from '../../content/baseline';
import { buildSystemMap } from '../../domain/selectors';
import { building, decide, fade, newGame, REACH, step, type GameState } from './engine';
import { PlayApp } from './PlayApp';
import { BUILDING_RADIUS, buildTown, deciderFor, type Town } from './town';

/** Puts the truck next to a building and runs one frame. */
function arriveAt(town: Town, s: GameState, id: string) {
  const b = building(town, id);
  const moved = { ...s, truck: { ...s.truck, x: b.x, y: b.y + REACH - 10, vx: 0, vy: 0 } };
  return step(town, moved, { dx: 0, dy: 0 }, 0.016);
}

describe('buildTown', () => {
  it.each(options.map((o) => [o.title, o] as const))(
    '%s: one delivery per new or changed link',
    (_, option) => {
      const town = buildTown(option);
      const map = buildSystemMap(option.actions, baseline);
      expect(town.missions).toHaveLength(map.links.filter((l) => l.status !== 'existing').length);
      expect(town.missions.length).toBeGreaterThan(0);
      for (const m of town.missions) {
        expect(town.buildings.some((b) => b.id === m.from)).toBe(true);
        expect(town.buildings.some((b) => b.id === m.to)).toBe(true);
      }
    },
  );

  it.each(options.map((o) => [o.title, o] as const))(
    '%s: buildings do not overlap',
    (_, option) => {
      const { buildings } = buildTown(option);
      for (const a of buildings) {
        for (const b of buildings) {
          if (a !== b)
            expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(BUILDING_RADIUS * 2);
        }
      }
    },
  );
});

it('gives every building its real name', () => {
  for (const option of options) {
    for (const b of buildTown(option).buildings) expect(b.name).not.toBe(b.id);
  }
});

describe('step', () => {
  const town = buildTown(options[0]);

  it('drives toward the input', () => {
    let s = newGame(town);
    const x0 = s.truck.x;
    for (let i = 0; i < 30; i++) s = step(town, s, { dx: 1, dy: 0 }, 0.016).state;
    expect(s.truck.x).toBeGreaterThan(x0);
  });

  it('cannot drive through a building', () => {
    const b = town.buildings[0];
    let s = newGame(town);
    s = { ...s, truck: { ...s.truck, x: b.x - 200, y: b.y } };
    for (let i = 0; i < 120; i++) s = step(town, s, { dx: 1, dy: 0 }, 0.016).state;
    expect(Math.hypot(s.truck.x - b.x, s.truck.y - b.y)).toBeGreaterThanOrEqual(BUILDING_RADIUS);
  });

  it('picks up, delivers, builds the road and finishes', () => {
    let s = newGame(town);
    for (const m of town.missions) {
      const picked = arriveAt(town, s, m.from);
      expect(picked.events.some((e) => e.type === 'pickup')).toBe(true);
      expect(picked.state.carrying).toBe(true);
      const dropped = arriveAt(town, picked.state, m.to);
      expect(dropped.events.some((e) => e.type === 'deliver')).toBe(true);
      expect(dropped.state.built).toContain(m.roadId);
      s = dropped.state;
    }
    expect(s.done).toBe(true);
    expect(s.mission).toBe(town.missions.length);
  });

  it('does not deliver to the wrong building', () => {
    const m = town.missions[0];
    const picked = arriveAt(town, newGame(town), m.from).state;
    const other = town.buildings.find((b) => b.id !== m.from && b.id !== m.to)!;
    const after = arriveAt(town, picked, other.id);
    expect(after.state.carrying).toBe(true);
    expect(after.state.mission).toBe(0);
  });

  it('collects a star', () => {
    const star = town.stars[0];
    const s = newGame(town);
    const { state, events } = step(
      town,
      { ...s, truck: { ...s.truck, x: star.x, y: star.y } },
      { dx: 0, dy: 0 },
      0.016,
    );
    expect(state.starCount).toBe(1);
    expect(events.some((e) => e.type === 'star')).toBe(true);
  });
});

describe('PlayApp', () => {
  it('shows how to play, then the towns, then the drive', async () => {
    const user = userEvent.setup();
    render(<PlayApp />);
    expect(screen.getByRole('list', { name: 'How to play' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^▶ play$/i }));
    expect(screen.getByRole('heading', { name: 'Pick a town' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /trucks and trains/i }));
    expect(screen.getByText(/get the box at/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Honk' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to towns' }));
    expect(screen.getByRole('heading', { name: 'Pick a town' })).toBeInTheDocument();
  });
});

describe('Who shows up? (room mode)', () => {
  const town = buildTown(options[0]);

  it('asks the side Scania needs, never Scania, and only actors', () => {
    expect(deciderFor('scania', 'hauliers')).toBe('hauliers');
    expect(deciderFor('hauliers', 'scania')).toBe('hauliers');
    expect(deciderFor('energy-providers', 'swapping-facilities')).toBe('energy-providers');
    expect(deciderFor('battery-sorting', 'recyclers')).toBe('recyclers');
    // Scania decides only for its own investments: links to a facility, with no one else to ask.
    const isActor = (id: string) => systemNodes.find((n) => n.id === id)?.kind === 'actor';
    for (const option of options) {
      for (const m of buildTown(option).missions) {
        expect(isActor(m.decider)).toBe(true);
        if (m.decider === 'scania') {
          const other = m.from === 'scania' ? m.to : m.from;
          expect(isActor(other)).toBe(false);
        }
      }
    }
  });

  it('stops at the drop-off and waits for an answer', () => {
    const m = town.missions[0];
    const picked = arriveAt(town, newGame(town, 'room'), m.from).state;
    const there = arriveAt(town, picked, m.to);
    expect(there.events.some((e) => e.type === 'ask')).toBe(true);
    expect(there.state.asking).toBe(true);
    expect(there.state.mission).toBe(0);
    // Still waiting a frame later, even with the arrow keys held.
    const later = step(town, there.state, { dx: 1, dy: 0 }, 0.1).state;
    expect(later.asking).toBe(true);
    expect(later.truck.x).toBeCloseTo(there.state.truck.x);
  });

  it('a no-show moves on without building the road', () => {
    const m = town.missions.find(
      (x) => x.status === 'new' && !town.roads.find((r) => r.id === x.roadId)?.baselineIds.length,
    )!;
    let s = newGame(town, 'room');
    s = { ...s, mission: town.missions.indexOf(m) };
    s = arriveAt(town, arriveAt(town, s, m.from).state, m.to).state;
    const { state, events } = decide(town, s, 'no-show');
    expect(events.some((e) => e.type === 'refuse')).toBe(true);
    expect(state.outcomes[m.id]).toBe('no-show');
    expect(state.built).not.toContain(m.roadId);
    expect(state.asking).toBe(false);
  });

  it('showing up builds the road, and the old way can fade', () => {
    const m = town.missions.find((x) => x.replaces)!;
    let s = newGame(town, 'room');
    s = { ...s, mission: town.missions.indexOf(m) };
    s = arriveAt(town, arriveAt(town, s, m.from).state, m.to).state;
    const shown = decide(town, s, 'showed-up').state;
    expect(shown.outcomes[m.id]).toBe('showed-up');
    expect(shown.built).toContain(m.roadId);
    expect(fade(shown, m.replaces!.id).faded).toEqual([m.replaces!.id]);
  });

  it('play mode never asks', () => {
    const m = town.missions[0];
    const picked = arriveAt(town, newGame(town), m.from).state;
    const there = arriveAt(town, picked, m.to);
    expect(there.events.some((e) => e.type === 'ask')).toBe(false);
    expect(there.state.mission).toBe(1);
  });

  it('opens from the start screen with role cards', async () => {
    const user = userEvent.setup();
    render(<PlayApp />);
    await user.click(screen.getByRole('button', { name: /who shows up/i }));
    await user.click(screen.getByRole('button', { name: /fill up every truck/i }));
    expect(screen.getByRole('heading', { name: 'Who shows up?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /role cards/i }));
    expect(screen.getByRole('heading', { name: 'Hauliers' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Illuminator' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /back/i }));
    await user.click(screen.getByRole('button', { name: /start/i }));
    expect(screen.getByText(/get the box at/i)).toBeInTheDocument();
  });
});
