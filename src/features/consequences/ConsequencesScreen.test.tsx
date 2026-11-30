import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { consequenceCategories, consequencesScreen, reflection } from '../../content/copy';
import { options } from '../../content/options';
import { ConsequencesScreen } from './ConsequencesScreen';

const option = options.find((o) => o.id === 'multimodal-logistics')!;
const [roadRail, swapping, shared] = option.actions;

function setup(actions = [roadRail, shared]) {
  const onTryAnother = vi.fn();
  const onRestart = vi.fn();
  render(
    <ConsequencesScreen
      option={option}
      actions={actions}
      onTryAnother={onTryAnother}
      onRestart={onRestart}
    />,
  );
  return { onTryAnother, onRestart, user: userEvent.setup() };
}

const panel = (title: string) => screen.getByRole('region', { name: title });

describe('ConsequencesScreen', () => {
  it('shows the four categories, in the brief’s order', () => {
    setup();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(expect.arrayContaining(Object.values(consequenceCategories)));
    const order = Object.values(consequenceCategories).map((t) => titles.indexOf(t));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('shows only the chosen actions’ consequences, each in its category', () => {
    setup();
    for (const action of [roadRail, shared]) {
      for (const c of action.consequences) {
        const region = panel(consequenceCategories[c.category]);
        expect(within(region).getByText(c.text, { exact: false })).toBeInTheDocument();
      }
    }
    for (const c of swapping.consequences) {
      expect(screen.queryByText(c.text, { exact: false })).not.toBeInTheDocument();
    }
  });

  it('tags each consequence with its action and its events’ states', () => {
    setup([swapping]);
    const c = swapping.consequences[0];
    const item = screen.getByText(c.text, { exact: false }).closest('li')!;
    expect(within(item).getByText('2')).toBeInTheDocument();
    for (const event of c.dependsOn) {
      expect(within(item).getByText(event.label)).toBeInTheDocument();
    }
  });

  it('puts who benefits under Economic Value and unintended effects under Risks', () => {
    setup([roadRail]);
    const economic = panel(consequenceCategories.economic);
    expect(within(economic).getByText(consequencesScreen.beneficiaries)).toBeInTheDocument();
    for (const text of roadRail.beneficiaries)
      expect(within(economic).getByText(text)).toBeVisible();
    const risk = panel(consequenceCategories.risk);
    expect(within(risk).getByText(consequencesScreen.unintendedEffects)).toBeInTheDocument();
    for (const text of roadRail.unintendedEffects)
      expect(within(risk).getByText(text)).toBeVisible();
  });

  it('ends with the reflection, Try another strategy and Restart', async () => {
    const { onTryAnother, onRestart, user } = setup();
    const region = panel(reflection.title);
    for (const q of reflection.questions) expect(within(region).getByText(q)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: consequencesScreen.tryAnother }));
    expect(onTryAnother).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Restart' }));
    expect(onRestart).toHaveBeenCalled();
  });
});
