import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button, Card, Chip, StepIndicator } from '.';

const steps = [
  { id: 'intro', label: 'Intro' },
  { id: 'leverage', label: 'Leverage' },
  { id: 'strategy', label: 'Strategy' },
  { id: 'actions', label: 'Actions' },
  { id: 'consequences', label: 'Consequences' },
];

describe('Button', () => {
  it('is a real button that defaults to type="button"', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Next</Button>);
    const button = screen.getByRole('button', { name: 'Next' });
    expect(button).toHaveAttribute('type', 'button');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not fire when disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Next
      </Button>,
    );
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('Card', () => {
  it('renders as the requested element', () => {
    render(
      <Card as="section" aria-label="Strategy">
        Body
      </Card>,
    );
    expect(screen.getByRole('region', { name: 'Strategy' })).toHaveTextContent('Body');
  });
});

describe('Chip', () => {
  it('gives a short chip its full text for screen readers', () => {
    render(<Chip title="Fleet Management">1</Chip>);
    expect(screen.getByText('1', { exact: false })).toHaveTextContent('1: Fleet Management');
  });
});

describe('StepIndicator', () => {
  it('marks the current step', () => {
    render(<StepIndicator steps={steps} current={2} />);
    expect(screen.getByRole('navigation', { name: 'Progress' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    const current = screen.getByText('Strategy').closest('[aria-current]');
    expect(current).toHaveAttribute('aria-current', 'step');
  });

  it('lets the player go back to an earlier step, but not jump ahead', async () => {
    const onSelect = vi.fn();
    render(<StepIndicator steps={steps} current={2} onSelect={onSelect} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Back to step 2: Leverage' }));
    expect(onSelect).toHaveBeenCalledWith(1);
  });
});
