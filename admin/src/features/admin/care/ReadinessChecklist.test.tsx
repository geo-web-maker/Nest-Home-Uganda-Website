import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ReadinessChecklist, type ReadinessItem, type SettingRow } from './ReadinessChecklist';
import { suggestVersion } from './readinessGuide';

const items: ReadinessItem[] = [
  { id: 'care.module_enabled', label: 'Care Module Enabled', status: 'missing' },
  { id: 'field.max_accuracy_m', label: 'Field Max Accuracy M', status: 'set' },
  { id: 'privacy.notice_version', label: 'Privacy Notice Version', status: 'missing' },
  { id: 'retention.photos_months', label: 'Retention Photos Months', status: 'missing' },
  { id: 'ops.restore_test_passed', label: 'Ops Restore Test Passed', status: 'missing' },
  { id: 'team.supervisor_and_nurse', label: 'At least one supervisor has a nurse', status: 'missing' },
];
const settings: SettingRow[] = [
  { id: 'care.module_enabled', type: 'boolean', value: false },
  { id: 'field.max_accuracy_m', type: 'integer', value: 100 },
  { id: 'privacy.notice_version', type: 'text', value: '' },
  { id: 'retention.photos_months', type: 'integer', value: 0 },
  { id: 'ops.restore_test_passed', type: 'boolean', value: false },
];

function setup(props: Partial<React.ComponentProps<typeof ReadinessChecklist>> = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<MemoryRouter><ReadinessChecklist items={items} settings={settings} canWrite onSave={onSave} noun="go-live checks" {...props} /></MemoryRouter>);
  return onSave;
}

describe('ReadinessChecklist', () => {
  it('summarises progress and shows a progress bar', () => {
    setup();
    expect(screen.getByText('1 of 6 go-live checks done. 5 to finish.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '17');
  });

  it('gives every missing item a plain title, a reason and a control, not the raw setting name', () => {
    setup();
    expect(screen.queryByText('Care Module Enabled')).not.toBeInTheDocument();
    const card = screen.getByText('Switch the care module on').closest('li')!;
    expect(within(card).getByText(/cannot check in to visits/i)).toBeInTheDocument();
    expect(within(card).getByRole('checkbox')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('saves a toggle, a number and a version, and rejects a bad number before calling the server', async () => {
    const onSave = setup();
    await userEvent.click(within(screen.getByText('Switch the care module on').closest('li')!).getByRole('checkbox'));
    await userEvent.click(within(screen.getByText('Switch the care module on').closest('li')!).getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith('care.module_enabled', true);

    const photos = screen.getByText('Keep visit photos for').closest('li')!;
    await userEvent.type(within(photos).getByRole('spinbutton'), '500');
    await userEvent.click(within(photos).getByRole('button', { name: 'Save' }));
    expect(within(photos).getByRole('alert')).toHaveTextContent('from 1 to 120');
    expect(onSave).toHaveBeenCalledTimes(1);

    await userEvent.clear(within(photos).getByRole('spinbutton'));
    await userEvent.type(within(photos).getByRole('spinbutton'), '24');
    await userEvent.click(within(photos).getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenLastCalledWith('retention.photos_months', 24);
  });

  it('offers a dated version for notice versions', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'));
    const onSave = setup();
    vi.useRealTimers();
    const card = screen.getByText('Privacy notice version').closest('li')!;
    await userEvent.click(within(card).getByRole('button', { name: /today/i }));
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith('privacy.notice_version', expect.stringMatching(/^v1-\d{4}-\d{2}-\d{2}$/));
    expect(suggestVersion(new Date('2026-12-15T10:00:00Z'))).toBe('v1-2026-12-15');
  });

  it('shows the server error beside the field when saving fails', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('Value out of range'));
    setup({ onSave });
    const card = screen.getByText('Keep visit photos for').closest('li')!;
    await userEvent.type(within(card).getByRole('spinbutton'), '12');
    await userEvent.click(within(card).getByRole('button', { name: 'Save' }));
    expect(await within(card).findByRole('alert')).toHaveTextContent('Value out of range');
  });

  it('links the restore test to Backups, with nothing to tick, and links team items to the page that fixes them', () => {
    setup();
    const restore = screen.getByText('A restore test worked').closest('li')!;
    expect(within(restore).getByRole('link', { name: 'Open backups' })).toHaveAttribute('href', '/backups');
    expect(within(restore).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(restore).getByText(/checked automatically after each nightly backup/i)).toBeInTheDocument();
    expect(within(screen.getByText('A supervisor with at least one nurse').closest('li')!).getByRole('link', { name: 'Open nurses' })).toHaveAttribute('href', '/care/nurses');
  });

  it('keeps finished items in a Done group that can still be changed', () => {
    setup();
    expect(screen.getByText('Done (1)')).toBeInTheDocument();
  });

  it('hides the editors but still lists what is missing when the person cannot write', () => {
    setup({ canWrite: false });
    expect(screen.getByText(/ask someone with care settings access/i)).toBeInTheDocument();
    expect(screen.getByText('Switch the care module on')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('says so when everything is done', () => {
    setup({ items: items.map((item) => ({ ...item, status: 'set' })) });
    expect(screen.getByText('All go-live checks are done.')).toBeInTheDocument();
  });

  it('still lists a check the guide does not know, using the server label', () => {
    setup({ items: [{ id: 'new.future_check', label: 'New Future Check', status: 'missing' }] });
    expect(screen.getByText('New Future Check')).toBeInTheDocument();
  });
});
