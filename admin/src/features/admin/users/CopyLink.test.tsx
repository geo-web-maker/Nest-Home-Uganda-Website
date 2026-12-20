import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IssuedCredentialsPanel } from './IssuedCredentialsPanel';
import { PasswordResetPanel } from './PasswordResetPanel';
import { DELIVERIES } from './userManagementShared';
import type { AdminUser } from './types';

const labels: Record<string, string> = {
  'users.delivery.email': 'Email a set-password link',
  'users.delivery.sms': 'Text a set-password link',
  'users.delivery.link': 'Show me a set-password link to copy',
  'users.delivery.temp_password': 'Show me a temporary password',
  'users.deliveryLegend': 'How should this person get access?',
  'users.issuedLink': 'Set-password link',
  'users.copyLink': 'Copy link',
  'users.copied': 'Copied',
  'users.copy': 'Copy',
  'users.dismiss': 'Done',
  'users.resetSend': 'Reset password',
  'users.resetHeading': 'Reset password',
  'users.issuedHeading': 'Access',
  'common.cancel': 'Cancel',
};
const t = (key: string) => labels[key] ?? key;
const person = { id: 'u1', name: 'Ajaro Manuela' } as AdminUser;

describe('copy set-password link', () => {
  it('offers the link as a delivery choice', () => {
    expect(DELIVERIES).toContain('link');
    render(<PasswordResetPanel resetting={person} resetDelivery={['email']} setResetDelivery={vi.fn()} isPending={false} errorText={null} t={t} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: 'Show me a set-password link to copy' })).toBeInTheDocument();
  });

  it('shows the issued link and copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<IssuedCredentialsPanel issued={{ name: 'Ajaro', link: 'https://admin.test/set-password?token=abc&purpose=reset' }} copied={false} t={t} onCopied={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.getByDisplayValue('https://admin.test/set-password?token=abc&purpose=reset')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(writeText).toHaveBeenCalledWith('https://admin.test/set-password?token=abc&purpose=reset');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument());
  });

  it('shows no link field when no link was issued', () => {
    render(<IssuedCredentialsPanel issued={{ name: 'Ajaro' }} copied={false} t={t} onCopied={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Copy link' })).not.toBeInTheDocument();
  });
});
