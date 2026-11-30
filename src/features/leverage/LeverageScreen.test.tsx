import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { eventTime, leverage } from '../../content/copy';
import { options } from '../../content/options';
import { LeverageScreen } from './LeverageScreen';

describe('LeverageScreen', () => {
  it('names the leverage point and its basis', () => {
    render(<LeverageScreen />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(leverage.title);
    expect(screen.getByText(leverage.basis)).toBeInTheDocument();
    expect(screen.getByText(leverage.text)).toBeInTheDocument();
  });

  it('explains event time: both ways of planning and the three event states', () => {
    render(<LeverageScreen />);
    expect(screen.getByRole('heading', { name: eventTime.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: eventTime.linear.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: eventTime.event.title })).toBeInTheDocument();
    for (const { label, text } of Object.values(eventTime.states)) {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText(new RegExp(eventTime.caution))).toBeInTheDocument();
  });

  it('previews the four strategies with their focus, without letting the player choose yet', () => {
    render(<LeverageScreen />);
    for (const option of options) {
      expect(screen.getByText(option.title)).toBeInTheDocument();
      expect(screen.getByText(option.focus)).toBeInTheDocument();
    }
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
