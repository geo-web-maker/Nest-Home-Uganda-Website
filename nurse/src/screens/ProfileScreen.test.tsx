import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ProfileScreen } from './ProfileScreen';
import type { FieldProfile } from '../app/useFieldProfile';

function renderProfile(profile: FieldProfile | null = null, actions: { onCheckUpdate?: () => void; onLogout?: () => void } = {}) {
  return render(<MemoryRouter><ProfileScreen
    profile={profile} appVersion="0.1.0" versionInfo={null} remindersEnabled={false}
    inboxEnabled={false} inbox={[]} inboxMessage="" visits={[]} busy={false}
    onSync={vi.fn()} onEnableReminders={vi.fn()} onDisableReminders={vi.fn()}
    onCheckUpdate={actions.onCheckUpdate ?? vi.fn()} onLogout={actions.onLogout ?? vi.fn()}
  /></MemoryRouter>);
}

const menu = () => screen.getByRole('navigation', { name: /profile settings/i });
const open = (name: RegExp) => fireEvent.click(within(menu()).getByRole('button', { name }));

describe('nurse profile menu', () => {
  it('shows identity, buttons and sign out, with no section content', () => {
    const onLogout = vi.fn();
    renderProfile({ user_id: 'nurse-42', display_name: 'Amina Nakato', consents_required: [] }, { onLogout });
    expect(screen.getByRole('heading', { name: 'Amina Nakato' })).toBeInTheDocument();
    expect(screen.queryByText('nurse-42')).toBeNull();
    expect(within(menu()).getByRole('link', { name: /sync/i })).toHaveAttribute('href', '/sync');
    expect(within(menu()).getByRole('link', { name: /app center/i })).toHaveAttribute('href', '/app-center');
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('opens one section at a time and goes back to the menu', () => {
    renderProfile({ user_id: 'nurse-42', consents_required: [] });
    open(/device and account details/i);
    expect(screen.getByText('nurse-42')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /profile settings/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /back to profile/i }));
    expect(menu()).toBeInTheDocument();
  });

  it('checks for an update from its section', () => {
    const onCheckUpdate = vi.fn();
    renderProfile(null, { onCheckUpdate });
    open(/application updates/i);
    fireEvent.click(screen.getByRole('button', { name: /check for update/i }));
    expect(onCheckUpdate).toHaveBeenCalledTimes(1);
  });

  it('explains location and system settings under permissions', () => {
    renderProfile();
    open(/permissions and privacy/i);
    expect(screen.getByText(/background location capture is not implemented in this build/i)).toBeTruthy();
    expect(screen.getByText(/open your phone settings app manually/i)).toBeTruthy();
  });
});
