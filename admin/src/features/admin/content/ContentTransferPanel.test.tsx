import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ImportReview, formatBytes, type TransferPlan } from './ContentTransferPanel';

const plan: TransferPlan = {
  deletes: 0,
  totals: { new: 1, replace: 1, unchanged: 1, no_id: 1 },
  sections: [
    {
      section: 'services', new: 1, replace: 1, unchanged: 1, no_id: 0, total: 3, truncated: false,
      rows: [
        { action: 'new', label: 'Newborn care', id: '', changes: [], no_id: false },
        { action: 'replace', label: 'Elder care', id: 'a1', changes: [{ field: 'summary', from: 'Old text', to: 'New text' }], no_id: false },
        { action: 'unchanged', label: 'Wound care', id: 'a2', changes: [], no_id: false },
      ],
    },
    { section: 'team', new: 1, replace: 0, unchanged: 0, no_id: 1, total: 1, truncated: false, rows: [{ action: 'new', label: 'Sample Nurse', id: '', changes: [], no_id: true }] },
  ],
  settings: [{ group: 'seo', total: 2, changed: 1, changes: [{ field: 'home_title', from: 'Old', to: 'New' }] }],
};

describe('ImportReview', () => {
  it('shows new, replaced and unchanged counts and what changes in a replaced record', () => {
    render(<ImportReview data={{ counts: {}, plan }} filename="export.zip" />);
    expect(screen.getByLabelText('Import summary')).toHaveTextContent('1 new');
    expect(screen.getByLabelText('Import summary')).toHaveTextContent('1 will be replaced');
    expect(screen.getByText(/no ID or natural key/)).toBeInTheDocument();
    expect(screen.getByText('Old text')).toBeInTheDocument();
    expect(screen.getByText('New text')).toBeInTheDocument();
  });

  it('filters to replaced records only', async () => {
    render(<ImportReview data={{ counts: {}, plan }} filename="export.zip" />);
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'replace');
    expect(screen.getByText('Elder care')).toBeInTheDocument();
    expect(screen.queryByText('Newborn care')).not.toBeInTheDocument();
  });
});

describe('formatBytes', () => {
  it('uses readable units', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
