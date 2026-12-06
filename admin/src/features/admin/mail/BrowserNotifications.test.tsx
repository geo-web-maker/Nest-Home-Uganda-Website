// Written without running (authoring session had no installed dependencies).
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BrowserNotifications } from './BrowserNotifications';
import type { MailPush } from './useMailPush';

const base: MailPush = { available: false, subscribed: false, blocked: false, busy: false, error: '', note: '', toggle: vi.fn(async () => undefined) };

describe('BrowserNotifications', () => {
  it('offers the button when notifications are available', () => {
    render(<BrowserNotifications push={{ ...base, available: true }} />);
    expect(screen.getByRole('button', { name: 'Turn on notifications' })).toBeEnabled();
  });

  it('shows the state when already on or blocked', () => {
    const { rerender } = render(<BrowserNotifications push={{ ...base, available: true, subscribed: true }} />);
    expect(screen.getByRole('button', { name: 'Notifications on' })).toBeInTheDocument();
    rerender(<BrowserNotifications push={{ ...base, available: true, blocked: true }} />);
    expect(screen.getByRole('button', { name: 'Notifications blocked' })).toBeDisabled();
  });

  it('explains why instead of hiding when they are not set up', () => {
    render(<BrowserNotifications push={{ ...base, note: 'Browser notifications are not set up yet.' }} />);
    expect(screen.getByText(/not set up yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows an error from turning them on', () => {
    render(<BrowserNotifications push={{ ...base, available: true, error: 'Notifications were not allowed.' }} />);
    expect(screen.getByText('Notifications were not allowed.')).toBeInTheDocument();
  });
});
