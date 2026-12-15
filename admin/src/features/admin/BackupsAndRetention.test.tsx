import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { BackupsHealthPage, DataRetentionPage } from './GovernancePages';

const auth = vi.hoisted(() => ({ scopes: ['carecfg:read', 'carecfg:write'] as string[] }));
vi.mock('./auth/useAuth', () => ({
  useAuth: () => ({ status: 'signedIn', user: { id: '1', name: 'Root', email: 'r@x.test', scopes: auth.scopes, is_superadmin: false } }),
}));
vi.mock('@shared/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/lib/api/client')>();
  return { ...actual, apiClient: { get: vi.fn(), put: vi.fn() } };
});

const readiness = {
  ready: false,
  items: [
    { id: 'retention.photos_months', label: 'Retention Photos Months', status: 'missing' },
    { id: 'retention.sos_months', label: 'Retention Sos Months', status: 'set' },
    { id: 'ops.restore_test_passed', label: 'Ops Restore Test Passed', status: 'missing' },
    { id: 'ops.database_off_m0', label: 'Ops Database Off M0', status: 'missing' },
    { id: 'privacy.notice_text', label: 'Privacy Notice Text', status: 'missing' },
  ],
};
const settings = { items: [
  { id: 'retention.photos_months', type: 'integer', value: 0 },
  { id: 'retention.sos_months', type: 'integer', value: 36 },
  { id: 'ops.restore_test_passed', type: 'boolean', value: false },
  { id: 'ops.database_off_m0', type: 'boolean', value: false },
] };

function renderPage(page: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  auth.scopes = ['carecfg:read', 'carecfg:write'];
  vi.mocked(apiClient.get).mockImplementation(((path: string) => Promise.resolve(path.endsWith('/readiness') ? readiness : settings)) as never);
  vi.mocked(apiClient.put).mockResolvedValue({} as never);
});

describe('Backups and hosting health', () => {
  it('shows only the hosting checks, each with steps and a way to confirm it', async () => {
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText('A restore test worked')).toBeInTheDocument();
    expect(screen.getByText('Database is not on the free M0 tier')).toBeInTheDocument();
    expect(screen.queryByText('Privacy notice text')).not.toBeInTheDocument();
    expect(screen.getByText(/cannot see your hosting or backup provider/i)).toBeInTheDocument();
  });

  it('records a confirmation and reloads the checks', async () => {
    renderPage(<BackupsHealthPage />);
    const card = (await screen.findByText('A restore test worked')).closest('li')!;
    await userEvent.click(card.querySelector('input[type="checkbox"]')!);
    await userEvent.click(card.querySelector('button[type="submit"]')!);
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith('/admin/care/settings/ops.restore_test_passed', { value: true }));
  });

  it('has the standard icon Refresh in the header', async () => {
    renderPage(<BackupsHealthPage />);
    await screen.findByText('A restore test worked');
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(apiClient.get).mock.calls.filter(([p]) => p === '/admin/care/readiness').length).toBeGreaterThan(1));
  });
});

describe('Data and retention', () => {
  it('shows one card per kind of data, in months, with no raw setting names or source labels', async () => {
    renderPage(<DataRetentionPage />);
    expect(await screen.findByText('Keep visit photos for')).toBeInTheDocument();
    expect(screen.getByText('Keep SOS records for')).toBeInTheDocument();
    expect(screen.queryByText(/Built-in default/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Configured months/)).not.toBeInTheDocument();
    expect(screen.queryByText('A restore test worked')).not.toBeInTheDocument();
  });

  it('saves a retention period', async () => {
    renderPage(<DataRetentionPage />);
    const card = (await screen.findByText('Keep visit photos for')).closest('li')!;
    await userEvent.type(card.querySelector('input[type="number"]')!, '24');
    await userEvent.click(card.querySelector('button[type="submit"]')!);
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith('/admin/care/settings/retention.photos_months', { value: 24 }));
  });

  it('states that saving a policy does not prove deletion ran', async () => {
    renderPage(<DataRetentionPage />);
    expect(await screen.findByText(/does not show that a deletion job has run/i)).toBeInTheDocument();
  });

  it('is read-only without care settings write access', async () => {
    auth.scopes = ['carecfg:read'];
    renderPage(<DataRetentionPage />);
    await screen.findByText('Keep visit photos for');
    expect(document.querySelector('input[type="number"]')).toBeNull();
  });

  it('offers Try again when the checks cannot load', async () => {
    vi.mocked(apiClient.get).mockRejectedValue(new Error('down') as never);
    renderPage(<DataRetentionPage />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
