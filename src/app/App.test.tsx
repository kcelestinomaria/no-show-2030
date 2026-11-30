import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { sound } from '../lib/sound';
import { actionsScreen, consequencesScreen, intro, leverage, strategy } from '../content/copy';
import App from './App';

const heading = () => screen.getByRole('heading', { level: 1 });
const next = () => screen.getByRole('button', { name: 'Next' });
const start = () => screen.getByRole('button', { name: 'Start' });

/** Starts the app at a URL hash, as if the page were loaded there. */
function openAt(hash = '') {
  window.history.replaceState(null, '', `/${hash}`);
  return render(<App />);
}

/** Changes the hash as the browser would for Back, Forward or an edited URL. */
function browseTo(hash: string) {
  act(() => {
    window.history.replaceState(null, '', `/${hash}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  sound.setOn(false);
});

describe('App layout', () => {
  it('opens on the intro, with no Back or Restart', () => {
    openAt();
    expect(heading()).toHaveTextContent(intro.title);
    expect(screen.getByRole('navigation', { name: 'Progress' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restart' })).not.toBeInTheDocument();
    expect(start()).toBeEnabled();
  });

  it('moves between steps with Next and Back, and focuses the new screen', async () => {
    const user = userEvent.setup();
    openAt();
    await user.click(start());
    expect(heading()).toHaveTextContent(leverage.title);
    expect(heading()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(heading()).toHaveTextContent(intro.title);
  });

  it('disables Next on Strategy and says why', async () => {
    const user = userEvent.setup();
    openAt();
    await user.click(start());
    await user.click(next());
    expect(heading()).toHaveTextContent(strategy.title);
    expect(next()).toBeDisabled();
    expect(next()).toHaveAccessibleDescription('Choose a strategy to continue.');
  });

  it('enables Next once a strategy is chosen, and moves on to Actions', async () => {
    const user = userEvent.setup();
    openAt('#/strategy');
    await user.click(screen.getByRole('button', { name: 'Multimodal Logistics' }));
    expect(window.location.hash).toBe('#/strategy?strategy=multimodal-logistics');
    expect(next()).toBeEnabled();
    await user.click(next());
    expect(heading()).toHaveTextContent(actionsScreen.title);
  });

  it('disables Next on Actions until an action is chosen', () => {
    openAt('#/actions?strategy=multimodal-logistics');
    expect(next()).toBeDisabled();
    expect(next()).toHaveAccessibleDescription('Choose at least one action to continue.');
  });

  it('has no Next on the last step', () => {
    openAt('#/consequences?strategy=multimodal-logistics&actions=road-rail');
    expect(heading()).toHaveTextContent(consequencesScreen.title);
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('goes back to an earlier step from the step indicator', async () => {
    const user = userEvent.setup();
    openAt('#/consequences?strategy=multimodal-logistics&actions=road-rail');
    await user.click(screen.getByRole('button', { name: 'Back to step 3: Strategy' }));
    expect(heading()).toHaveTextContent(strategy.title);
    expect(window.location.hash).toBe('#/strategy?strategy=multimodal-logistics&actions=road-rail');
  });

  it('restarts from the beginning with nothing chosen', async () => {
    const user = userEvent.setup();
    openAt('#/consequences?strategy=multimodal-logistics&actions=road-rail');
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Restart' }));
    expect(heading()).toHaveTextContent(intro.title);
    expect(window.location.hash).toBe('#/intro');
  });
});

describe('App and the URL', () => {
  it('writes the step to the URL, with a new history entry per step', async () => {
    const user = userEvent.setup();
    openAt();
    expect(window.location.hash).toBe('#/intro');
    const before = window.history.length;
    await user.click(start());
    expect(window.location.hash).toBe('#/leverage');
    expect(window.history.length).toBe(before + 1);
  });

  it('opens a shared link on its step, with its choices', () => {
    openAt('#/consequences?strategy=multimodal-logistics&actions=road-rail');
    expect(heading()).toHaveTextContent(consequencesScreen.title);
  });

  it('corrects an invalid link in place, without a new history entry', () => {
    const before = window.history.length;
    openAt('#/consequences?strategy=nope');
    expect(heading()).toHaveTextContent(strategy.title);
    expect(window.location.hash).toBe('#/strategy');
    expect(window.history.length).toBe(before);
  });

  it('follows the browser’s Back and Forward buttons', () => {
    openAt('#/leverage');
    browseTo('#/intro');
    expect(heading()).toHaveTextContent(intro.title);
    browseTo('#/actions?strategy=multimodal-logistics');
    expect(heading()).toHaveTextContent(actionsScreen.title);
  });
});

describe('App: N12', () => {
  it('names the step in the browser tab', async () => {
    const user = userEvent.setup();
    openAt();
    expect(document.title).toBe(intro.title);
    await user.click(start());
    expect(document.title).toBe('Leverage · No-Show 2030');
  });

  it('has a sound toggle that is off by default and can be turned on', async () => {
    const user = userEvent.setup();
    openAt();
    const toggle = screen.getByRole('button', { name: 'Sound' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(sound.on).toBe(true);
  });
});
