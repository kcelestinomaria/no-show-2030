import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PlayResult } from '../../lib/auth';
import type { PlayerState, UsePlayer } from '../../lib/usePlayer';
import { UsernameForm } from './UsernameForm';

const ada = { id: 'u1', nickname: 'Ada', role: 'player' as const, isGuest: true };

function account(state: PlayerState, result?: PlayResult): UsePlayer {
  return {
    state,
    play: vi.fn(async () => result ?? { ok: true as const, player: ada }),
    signOut: vi.fn(async () => {}),
    deleteMyData: vi.fn(async () => true),
  };
}

describe('UsernameForm', () => {
  it('renders nothing in offline mode', () => {
    const { container } = render(<UsernameForm account={account({ status: 'offline' })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('signs a new player in with the username they type', async () => {
    const value = account({ status: 'signed-out' });
    render(<UsernameForm account={value} />);
    await userEvent.type(screen.getByLabelText('Username'), 'Ada');
    await userEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(value.play).toHaveBeenCalledWith('Ada');
  });

  it('shows why a name was refused, and the guest name meanwhile', async () => {
    const taken: PlayResult = { ok: false, reason: 'taken', message: 'That username is taken.' };
    const value = account({ status: 'ready', player: { ...ada, nickname: 'Guest 1A2B' } }, taken);
    render(<UsernameForm account={value} />);
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    await userEvent.clear(screen.getByLabelText('Username'));
    await userEvent.type(screen.getByLabelText('Username'), 'Ada');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That username is taken. For now you are Guest 1A2B.',
    );
    expect(screen.getByLabelText('Username')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows who is playing, with a way to change it', async () => {
    render(<UsernameForm account={account({ status: 'ready', player: ada })} />);
    expect(screen.getByText('Ada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText('Username')).toHaveValue('Ada');
  });

  it('says what is saved before someone plays', () => {
    render(<UsernameForm account={account({ status: 'signed-out' })} />);
    expect(screen.getByText(/We save your username and your choices/)).toBeInTheDocument();
  });

  it("deletes a player's data only after they confirm", async () => {
    const value = account({ status: 'ready', player: ada });
    render(<UsernameForm account={value} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete my data' }));
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(value.deleteMyData).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete my data' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete my data' }));
    expect(value.deleteMyData).toHaveBeenCalledOnce();
  });
});
