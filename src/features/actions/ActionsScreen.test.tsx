import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { actionsScreen } from '../../content/copy';
import { options } from '../../content/options';
import type { Action } from '../../domain/types';
import { ActionsScreen } from './ActionsScreen';

const option = options.find((o) => o.id === 'multimodal-logistics')!;
const [roadRail, swapping] = option.actions;

function setup(actions: readonly Action[] = []) {
  const onToggle = vi.fn();
  render(
    <ActionsScreen
      option={option}
      actions={actions}
      onToggle={onToggle}
      map={<div data-testid="map" />}
    />,
  );
  return { onToggle, user: userEvent.setup() };
}

describe('ActionsScreen: possible actions', () => {
  it('shows the three actions as checkboxes, named by number and title', () => {
    setup();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    option.actions.forEach((action, i) => {
      const box = screen.getByRole('checkbox', { name: `Action ${i + 1} ${action.title}` });
      expect(box).toHaveAccessibleDescription(action.description);
    });
  });

  it('gives the checklist a heading, so heading navigation reaches it', () => {
    setup();
    const heading = screen.getByRole('heading', { level: 2, name: actionsScreen.actionsHeading });
    expect(screen.getByRole('group', { name: actionsScreen.actionsHeading })).toContainElement(
      heading,
    );
  });

  it('ticks the chosen actions', () => {
    setup([swapping]);
    expect(screen.getByRole('checkbox', { name: /Battery-Swapping/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Road–Rail/ })).not.toBeChecked();
  });

  it('toggles an action from the checkbox or anywhere on its card', async () => {
    const { onToggle, user } = setup();
    await user.click(screen.getByRole('checkbox', { name: /Road–Rail/ }));
    expect(onToggle).toHaveBeenLastCalledWith(roadRail.id);
    await user.click(screen.getByText(swapping.title));
    expect(onToggle).toHaveBeenLastCalledWith(swapping.id);
  });

  it('toggles with the keyboard', async () => {
    const { onToggle, user } = setup();
    await user.tab();
    await user.keyboard(' ');
    expect(onToggle).toHaveBeenCalledWith(roadRail.id);
  });
});

describe('ActionsScreen: actors', () => {
  it('asks for an action before listing anyone', () => {
    setup();
    expect(screen.getByText(actionsScreen.actorsEmpty)).toBeInTheDocument();
  });

  it('lists each actor once, with a role per chosen action', () => {
    setup([roadRail, swapping]);
    const section = screen.getByRole('region', { name: actionsScreen.actorsHeading });
    const names = within(section)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(new Set(names).size).toBe(names.length);
    const scania = within(section).getByRole('heading', { name: 'Scania' }).closest('li')!;
    expect(within(scania).getAllByRole('listitem')).toHaveLength(2);
  });

  it('includes actors that have a role but no link on the map', () => {
    setup([swapping]);
    expect(screen.getByRole('heading', { name: 'Drivers' })).toBeInTheDocument();
    expect(screen.getByText('Swap batteries during their routes.')).toBeInTheDocument();
  });
});

describe('ActionsScreen: map', () => {
  it('places the map it is given under its heading', () => {
    setup();
    const section = screen.getByRole('region', { name: actionsScreen.mapHeading });
    expect(within(section).getByTestId('map')).toBeInTheDocument();
  });
});
