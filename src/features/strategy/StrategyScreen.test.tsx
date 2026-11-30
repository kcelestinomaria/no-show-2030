import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { strategy } from '../../content/copy';
import { options } from '../../content/options';
import { StrategyScreen, type StrategyScreenProps } from './StrategyScreen';

const MML = 'multimodal-logistics';

function setup(props: Partial<StrategyScreenProps> = {}) {
  const onChoose = vi.fn();
  render(<StrategyScreen selectedId={null} actionCount={0} onChoose={onChoose} {...props} />);
  return { onChoose, user: userEvent.setup() };
}

const card = (title: string) => screen.getByRole('button', { name: title });

describe('StrategyScreen', () => {
  it('shows the four strategies as cards with name, focus and description', () => {
    setup();
    for (const option of options) {
      expect(card(option.title)).toHaveAccessibleDescription(
        `${strategy.focusLabel}: ${option.focus}`,
      );
      expect(screen.getByText(option.summary)).toBeInTheDocument();
    }
  });

  it('chooses a strategy with a click', async () => {
    const { onChoose, user } = setup();
    await user.click(card('Multimodal Logistics'));
    expect(onChoose).toHaveBeenCalledWith(MML);
  });

  it('chooses a strategy from the keyboard', async () => {
    const { onChoose, user } = setup();
    await user.tab();
    expect(card(options[0].title)).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onChoose).toHaveBeenCalledWith(options[0].id);
  });

  it('marks the chosen strategy, not only by colour', () => {
    setup({ selectedId: MML });
    expect(card('Multimodal Logistics')).toHaveAttribute('aria-pressed', 'true');
    expect(card('Flexible Freight Demand')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(strategy.chosen)).toBeInTheDocument();
  });

  it('switches at once when no actions would be lost', async () => {
    const { onChoose, user } = setup({ selectedId: MML, actionCount: 0 });
    await user.click(card('Flexible Freight Demand'));
    expect(onChoose).toHaveBeenCalledWith('flexible-freight-demand');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does nothing when the chosen strategy is picked again', async () => {
    const { onChoose, user } = setup({ selectedId: MML, actionCount: 2 });
    await user.click(card('Multimodal Logistics'));
    expect(onChoose).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('switching with actions chosen', () => {
    it('asks first, with focus on keeping the current choice', async () => {
      const { onChoose, user } = setup({ selectedId: MML, actionCount: 2 });
      await user.click(card('Flexible Freight Demand'));
      expect(onChoose).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(
        strategy.confirmSwitch('Flexible Freight Demand', 'Multimodal Logistics', 2),
      );
      expect(screen.getByRole('button', { name: strategy.keep })).toHaveFocus();
    });

    it('switches when confirmed', async () => {
      const { onChoose, user } = setup({ selectedId: MML, actionCount: 2 });
      await user.click(card('Flexible Freight Demand'));
      await user.click(screen.getByRole('button', { name: strategy.switch }));
      expect(onChoose).toHaveBeenCalledWith('flexible-freight-demand');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('keeps the current strategy on "Keep my choices" or Escape', async () => {
      const { onChoose, user } = setup({ selectedId: MML, actionCount: 1 });
      await user.click(card('Flexible Freight Demand'));
      await user.click(screen.getByRole('button', { name: strategy.keep }));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(card('Multimodal Logistics')).toHaveFocus();

      await user.click(card('Flexible Freight Demand'));
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(onChoose).not.toHaveBeenCalled();
    });

    it('uses the singular for one action', () => {
      expect(strategy.confirmSwitch('A', 'B', 1)).toBe(
        'Switch to A? The action you chose for B will be cleared.',
      );
    });
  });
});
