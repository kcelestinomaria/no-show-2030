import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { intro } from '../../content/copy';
import { IntroScreen } from './IntroScreen';

describe('IntroScreen', () => {
  it('sets the scenario under one h1', () => {
    render(<IntroScreen />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(intro.title);
    for (const text of intro.paragraphs) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('lists the four steps of the game in order', () => {
    render(<IntroScreen />);
    const steps = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(steps.map((s) => within(s).getByRole('heading').textContent)).toEqual(
      intro.flow.map((s) => s.title),
    );
  });
});
