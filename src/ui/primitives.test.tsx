import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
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
