/* GENERATED from shared/mail-rich. Edit there, then run: node scripts/sync-mail-rich.mjs */
/** Shared mail action-bar anchor contract. Written for the app Vitest suites. */
// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MessageActionBar, type MessageActionBarProps } from '../react/MessageActionBar';

const base: MessageActionBarProps = {
  labels: {
    actions: 'Message actions',
    back: 'Back to list',
    reply: 'Reply',
    replyAll: 'Reply all',
    forward: 'Forward',
    star: 'Star',
    unstar: 'Unstar',
    trash: 'Trash',
    restore: 'Restore',
    editDraft: 'Edit draft',
  },
  starred: false,
  restorable: false,
  onBack: vi.fn(),
  onEditDraft: vi.fn(),
  onReply: vi.fn(),
  onReplyAll: vi.fn(),
  onForward: vi.fn(),
  onStar: vi.fn(),
  onTrash: vi.fn(),
  onRestore: vi.fn(),
};

describe('MessageActionBar Guide target', () => {
  it('marks only the primary Reply action when explicitly enabled', () => {
    const { rerender } = render(<MessageActionBar {...base} />);
    expect(screen.getByRole('button', { name: 'Reply' })).not.toHaveAttribute('data-guide');

    rerender(<MessageActionBar {...base} guidePrimaryAction />);
    expect(screen.getByRole('button', { name: 'Reply' })).toHaveAttribute('data-guide', 'admin.action');
    expect(screen.getByRole('button', { name: 'Reply all' })).not.toHaveAttribute('data-guide');
    expect(screen.getByRole('button', { name: 'Forward' })).not.toHaveAttribute('data-guide');
  });

  it('marks the primary Edit draft action instead of a reply action for drafts', () => {
    render(<MessageActionBar {...base} isDraft guidePrimaryAction />);
    expect(screen.getByRole('button', { name: 'Edit draft' })).toHaveAttribute('data-guide', 'admin.action');
    expect(screen.queryByRole('button', { name: 'Reply' })).not.toBeInTheDocument();
  });
});
