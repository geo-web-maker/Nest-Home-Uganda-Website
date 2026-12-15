import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@shared/lib/api/client';
import { describeMailError, MoreDetails } from './MoreDetails';

describe('mail error details', () => {
  it('keeps the plain sentence visible and the technical text hidden until asked', async () => {
    render(<MoreDetails detail={'Status: 500 (server_error)\nRequest: POST /api/v1/mail/drafts'} />);
    expect(screen.queryByText(/Status: 500/)).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'More details' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(screen.getByText(/Status: 500/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide details' })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(screen.queryByText(/Status: 500/)).not.toBeInTheDocument();
  });

  it('renders nothing when there is no detail', () => {
    const { container } = render(<MoreDetails detail="" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('puts the raw failure in the detail and a friendly sentence in the summary', () => {
    const error = new ApiError(500, 'server_error', 'Traceback (most recent call last)', {}, 'req-42', 'POST /api/v1/mail/drafts');
    const { summary, detail } = describeMailError(error, 'The message could not be sent.');
    expect(summary).toBe('The message could not be sent.');
    expect(detail).toContain('Traceback');
    expect(detail).toContain('req-42');
    expect(detail).toContain('POST /api/v1/mail/drafts');
  });
});
