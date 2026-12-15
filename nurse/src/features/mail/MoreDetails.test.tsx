import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MoreDetails, technicalDetail } from './MoreDetails';

describe('nurse mail error details', () => {
  it('hides the technical text until More details is pressed', async () => {
    render(<MoreDetails detail="Status: 0 (network_error)" />);
    expect(screen.queryByText(/network_error/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More details' }));
    expect(screen.getByText(/network_error/)).toBeInTheDocument();
  });

  it('collects detail, status, endpoint and request id from the API client object', () => {
    const text = technicalDetail({ status: 502, code: 'bad_gateway', detail: 'Upstream sent HTML', endpoint: 'POST /api/v1/mail/drafts', requestId: 'r-9' });
    expect(text).toContain('Upstream sent HTML');
    expect(text).toContain('Status: 502 (bad_gateway)');
    expect(text).toContain('r-9');
  });
});
