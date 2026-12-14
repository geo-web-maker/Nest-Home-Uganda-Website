import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MoreActions } from './MoreActions';
import { useDetailBack } from './useDetailBack';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }));

function Detail({ onBack }: { onBack: () => void }) {
  useDetailBack(true, onBack);
  return <MoreActions actions={[{ label: 'Edit', onSelect: vi.fn() }]} />;
}

describe('useDetailBack', () => {
  it('lets the topmost action sheet close before navigating back', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    render(<Detail onBack={onBack} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('group', { name: 'More actions' })).not.toBeInTheDocument();
    expect(onBack).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('keeps an open dialog in control of Escape', () => {
    const onBack = vi.fn();
    const { unmount } = render(<Detail onBack={onBack} />);
    const modal = document.createElement('section');
    modal.setAttribute('aria-modal', 'true');
    document.body.append(modal);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onBack).not.toHaveBeenCalled();

    modal.remove();
    unmount();
  });
});
