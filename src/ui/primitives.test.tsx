import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Icon, iconNames } from './Icon';
import { InfoTip } from './InfoTip';
import { Kbd } from './Kbd';

describe('InfoTip', () => {
  it('opens on focus, describes its button, and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<InfoTip label="event time">Time made of events.</InfoTip>);
    const button = screen.getByRole('button', { name: 'About event time' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    await user.tab();
    expect(button).toHaveFocus();
    expect(screen.getByRole('tooltip')).toHaveTextContent('Time made of events.');
    expect(button).toHaveAccessibleDescription('Time made of events.');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('stays open after a click or tap, and closes when the player clicks elsewhere', async () => {
    const user = userEvent.setup();
    render(
      <>
        <InfoTip label="thin">A date on a plan.</InfoTip>
        <p>Elsewhere</p>
      </>,
    );
    const button = screen.getByRole('button');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByText('Elsewhere'));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('InfoTip and scrolling', () => {
  // Tabbing to a tip scrolls it into view. That scroll must not close it (N11).
  const at = (top: number) =>
    ({ top, bottom: top + 18, left: 100, right: 118, width: 18, height: 18 }) as DOMRect;

  it('stays open and follows its button while the button is on screen', async () => {
    const user = userEvent.setup();
    render(<InfoTip label="thin">A date on a plan.</InfoTip>);
    const button = screen.getByRole('button');
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(at(300));
    await user.tab();
    fireEvent.scroll(window);
    expect(screen.getByRole('tooltip')).toBeInTheDocument();
  });

  it('closes once its button scrolls off screen', async () => {
    const user = userEvent.setup();
    render(<InfoTip label="thin">A date on a plan.</InfoTip>);
    const button = screen.getByRole('button');
    const rect = vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(at(300));
    await user.tab();
    rect.mockReturnValue(at(-200));
    fireEvent.scroll(window);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});

describe('Icon', () => {
  it('is hidden from assistive tech unless it has a title', () => {
    const { container } = render(
      <>
        <Icon name="arrow" />
        <Icon name="map" title="Map" />
      </>,
    );
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    expect(screen.getByRole('img', { name: 'Map' })).toBeInTheDocument();
  });

  it('renders every icon', () => {
    const { container } = render(
      <>
        {iconNames.map((n) => (
          <Icon key={n} name={n} />
        ))}
      </>,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(iconNames.length);
  });
});

describe('Kbd', () => {
  it('renders a kbd element', () => {
    render(<Kbd>Esc</Kbd>);
    expect(screen.getByText('Esc').tagName).toBe('KBD');
  });
});
