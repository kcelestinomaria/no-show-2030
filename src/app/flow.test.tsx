import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  actionsScreen,
  consequenceCategories,
  consequencesScreen,
  intro,
  leverage,
  strategy,
} from '../content/copy';
import App from './App';

// N9: the whole game, played through the real app as a player would.

const heading = () => screen.getByRole('heading', { level: 1 });
const button = (name: string) => screen.getByRole('button', { name });
const next = () => button('Next');

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('A full walk through the game', () => {
  it('goes from the intro to the consequences and back to another strategy', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(heading()).toHaveTextContent(intro.title);
    await user.click(button('Start'));
    expect(heading()).toHaveTextContent(leverage.title);
    await user.click(next());

    // Screen B: Next stays disabled until a strategy is chosen.
    expect(heading()).toHaveTextContent(strategy.title);
    expect(next()).toBeDisabled();
    await user.click(button('Multimodal Logistics'));
    expect(next()).toBeEnabled();
    await user.click(next());

    // Screen C: Next stays disabled until an action is chosen.
    expect(heading()).toHaveTextContent(actionsScreen.title);
    expect(next()).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Road–Rail/ }));
    await user.click(screen.getByRole('checkbox', { name: /Battery-Swapping/ }));
    expect(next()).toBeEnabled();
    expect(screen.getByRole('heading', { name: 'Drivers' })).toBeInTheDocument();

    // Unticking every action disables Next again.
    await user.click(screen.getByRole('checkbox', { name: /Road–Rail/ }));
    await user.click(screen.getByRole('checkbox', { name: /Battery-Swapping/ }));
    expect(next()).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Battery-Swapping/ }));
    await user.click(next());

    // Screen D
    expect(heading()).toHaveTextContent(consequencesScreen.title);
    for (const title of Object.values(consequenceCategories)) {
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    expect(window.location.hash).toBe(
      '#/consequences?strategy=multimodal-logistics&actions=battery-swapping',
    );

    // Try another strategy: back to Screen B, current choice kept until a switch.
    await user.click(button(consequencesScreen.tryAnother));
    expect(heading()).toHaveTextContent(strategy.title);
    expect(button('Multimodal Logistics')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('Circular Vehicle Lifecycle'));
    await user.click(button(strategy.switch));
    expect(window.location.hash).toBe('#/strategy?strategy=circular-vehicle-lifecycle');

    // The new strategy starts with nothing ticked.
    await user.click(next());
    expect(screen.getAllByRole('checkbox').every((box) => !(box as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(next()).toBeDisabled();
  });

  it('restarts from Screen D with nothing chosen', async () => {
    const user = userEvent.setup();
    window.history.replaceState(
      null,
      '',
      '/#/consequences?strategy=multimodal-logistics&actions=road-rail',
    );
    render(<App />);
    const main = screen.getByRole('main');
    await user.click(within(main).getByRole('button', { name: 'Restart' }));
    expect(heading()).toHaveTextContent(intro.title);
    expect(window.location.hash).toBe('#/intro');
  });

  it('keeps the chosen actions when going back from Screen D to Screen C', async () => {
    const user = userEvent.setup();
    window.history.replaceState(
      null,
      '',
      '/#/consequences?strategy=multimodal-logistics&actions=road-rail,shared-logistics',
    );
    render(<App />);
    await user.click(button('Back'));
    expect(heading()).toHaveTextContent(actionsScreen.title);
    expect(screen.getByRole('checkbox', { name: /Road–Rail/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Shared Integrated/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Battery-Swapping/ })).not.toBeChecked();
  });
});
