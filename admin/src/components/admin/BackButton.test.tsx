import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BackButton } from './BackButton';

describe('BackButton', () => {
  it('provides a compact, accessible return action', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<BackButton label="Back to clients" onClick={onClick} />);

    const button = screen.getByRole('button', { name: 'Back to clients' });
    expect(button).toHaveAttribute('data-size', 'compact');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
