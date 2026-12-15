import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { BackupsHealthPage, DataRetentionPage } from './GovernancePages';

const auth = vi.hoisted(() => ({ scopes: ['carecfg:read', 'carecfg:write', 'system:manage'] as string[] }));
vi.mock('./auth/useAuth', () => ({
  useAuth: () => ({ status: 'signedIn', user: { id: '1', name: 'Root', email: 'r@x.test', scopes: auth.scopes, is_superadmin: false } }),
}));
vi.mock('@shared/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/lib/api/client')>();
  return { ...actual, apiClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() } };
});

const readiness = {
  ready: false,
  items: [
    { id: 'retention.photos_months', label: 'Retention Photos Months', status: 'missing' },
    { id: 'retention.sos_months', label: 'Retention Sos Months', status: 'set' },
    { id: 'ops.restore_test_passed', label: 'Ops Restore Test Passed', status: 'missing' },
    { id: 'privacy.notice_text', label: 'Privacy Notice Text', status: 'missing' },
  ],
};
const settings = { items: [
  { id: 'retention.photos_months', type: 'integer', value: 0 },
  { id: 'retention.sos_months', type: 'integer', value: 36 },
  { id: 'ops.restore_test_passed', type: 'boolean', value: false },
] };

const backupHealth = {
  generated_at: '2026-12-15T14:00:00Z',
  internal: {
    ready: true,
    checks: [
      { key: 'config', label: 'Required backend variables', status: 'ready', detail: 'All required values are present.' },
      { key: 'database', label: 'Live database connections', status: 'ready', detail: 'Primary and care MongoDB connections answered a live ping.' },
      { key: 'storage', label: 'Backblaze B2 bucket access', status: 'ready', detail: 'The backend reached the configured bucket.' },
      { key: 'encryption', label: 'Backup encryption', status: 'ready', detail: 'Internal backups are enabled and encrypted.' },
      { key: 'scheduler', label: 'Nightly internal scheduler', status: 'ready', detail: 'Nightly backup job is scheduled.' },
      { key: 'last-primary', label: 'Latest primary database backup', status: 'ready', detail: '1.0 hours old; source: backend; 5 documents.' },
    ],
    last_backups: {
      primary: { finished_at: '2026-12-15T13:00:00Z', age_seconds: 3600, fresh: true, source: 'backend', documents: 5 },
      care: null,
    },
    schedule: { enabled: true, hour: 1, minute: 30, timezone: 'Africa/Kampala' },
  },
  github: {
    configured: true,
    repository: 'acme/nest',
    status: 'ready',
    detail: 'Workflow file is present and enabled.',
    workflow: { status: 'ready', name: 'backup.yml', state: 'active', url: 'https://github.com/acme/nest/actions/workflows/backup.yml' },
    secrets: {
      status: 'ready',
      detail: 'Names are visible; GitHub never returns secret values.',
      required: [
        { name: 'B2_ENDPOINT', present: true }, { name: 'B2_KEY', present: true },
        { name: 'B2_SECRET', present: true }, { name: 'BACKUP_BUCKET', present: true },
        { name: 'BACKUP_PASSPHRASE', present: true }, { name: 'BACKUP_SOURCE_URI_PRIMARY', present: true },
      ],
      optional: [{ name: 'BACKUP_SOURCE_URI_CARE', present: false }],
      missing: [], optional_missing: ['BACKUP_SOURCE_URI_CARE'],
    },
    variables: { status: 'ready', detail: 'GitHub variables are visible.', optional: [{ name: 'BACKUP_MAX_AGE_HOURS', present: true }], present: ['BACKUP_MAX_AGE_HOURS'] },
    runs: [{ id: 88, run_number: 12, status: 'completed', conclusion: 'success', event: 'schedule', created_at: '2026-12-15T00:30:00Z', updated_at: '2026-12-15T00:40:00Z', url: 'https://github.com/acme/nest/actions/runs/88' }],
    runs_status: 'ready',
  },
};

function renderPage(page: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter>{page}</MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  auth.scopes = ['carecfg:read', 'carecfg:write', 'system:manage'];
  vi.mocked(apiClient.get).mockImplementation(((path: string) => Promise.resolve(path.endsWith('/readiness') ? readiness : path.endsWith('/backup/health') ? structuredClone(backupHealth) : settings)) as never);
  vi.mocked(apiClient.post).mockImplementation(((path: string) => Promise.resolve(path.endsWith('/internal/run') ? { status: 'succeeded', message: 'The internal backup completed and the B2 marker was written.', results: { primary: { status: 'succeeded', documents: 9 } } } : { status: 'requested', force: true, repository: 'acme/nest', url: 'https://github.com/acme/nest/actions/workflows/backup.yml' })) as never);
  vi.mocked(apiClient.put).mockResolvedValue({} as never);
});

describe('Backups and hosting health', () => {
  it('shows live internal and GitHub checks, secret names and provider limitations', async () => {
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText('Live database connections')).toBeInTheDocument();
    expect(screen.getByText('Backblaze B2 bucket access')).toBeInTheDocument();
    expect(screen.getByText('GitHub Actions fallback')).toBeInTheDocument();
    expect(screen.getByText('BACKUP_SOURCE_URI_PRIMARY')).toBeInTheDocument();
    expect(screen.getByText(/GitHub only returns secret names, never their values/i)).toBeInTheDocument();
    expect(screen.getByText(/does not read Render or Vercel billing/i)).toBeInTheDocument();
    expect(screen.getByText(/Owner-recorded restore drill/i)).toBeInTheDocument();
    expect(screen.getByText(/does not connect to MongoDB or restore data/i)).toBeInTheDocument();
    expect(screen.queryByText(/does not depend on your database plan/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Privacy notice text')).not.toBeInTheDocument();
  });

  it('records a manual owner confirmation without presenting it as live restore evidence', async () => {
    renderPage(<BackupsHealthPage />);
    const card = (await screen.findByText('A restore test worked')).closest('li')!;
    await userEvent.click(card.querySelector('input[type="checkbox"]')!);
    await userEvent.click(card.querySelector('button[type="submit"]')!);
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith('/admin/care/settings/ops.restore_test_passed', { value: true }));
  });

  it('runs an internal backup only after the explicit confirmation', async () => {
    renderPage(<BackupsHealthPage />);
    const run = await screen.findByRole('button', { name: 'Run internal backup now' });
    expect(run).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/create and upload a fresh backup of the live database/i));
    await userEvent.click(run);
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/admin/care/ops/backup/internal/run', { confirm: true, force: true }));
    expect(await screen.findByText(/internal backup completed and the B2 marker was written/i)).toBeInTheDocument();
  });

  it('shows overall backup health separately from the ability to run a test', async () => {
    const stale = structuredClone(backupHealth);
    stale.internal.ready = false;
    stale.internal.last_backups.primary!.fresh = false;
    vi.mocked(apiClient.get).mockImplementation(((path: string) => Promise.resolve(path.endsWith('/readiness') ? readiness : path.endsWith('/backup/health') ? stale : settings)) as never);
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByText(/Nightly schedule: enabled · 01:30 \(Africa\/Kampala\)/)).toBeInTheDocument();
  });

  it('blocks internal run when the live preflight is not ready', async () => {
    const unhealthy = structuredClone(backupHealth);
    unhealthy.internal.checks.find((item) => item.key === 'storage')!.status = 'failed';
    vi.mocked(apiClient.get).mockImplementation(((path: string) => Promise.resolve(path.endsWith('/readiness') ? readiness : path.endsWith('/backup/health') ? unhealthy : settings)) as never);
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText('Backblaze B2 bucket access')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/create and upload a fresh backup of the live database/i));
    expect(screen.getByRole('button', { name: 'Run internal backup now' })).toBeDisabled();
  });

  it('dispatches the GitHub workflow with the selected force option', async () => {
    renderPage(<BackupsHealthPage />);
    const button = await screen.findByRole('button', { name: 'Dispatch GitHub backup' });
    await userEvent.click(screen.getByLabelText(/Force a fresh backup even when the existing marker is recent/i));
    await userEvent.click(screen.getByLabelText(/dispatches the backup workflow using the saved GitHub Actions secrets/i));
    await userEvent.click(button);
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith('/admin/care/ops/backup/github/run', { confirm: true, force: true }));
    expect(await screen.findByText(/Workflow dispatch accepted/i)).toBeInTheDocument();
  });

  it('does not request live diagnostics without system:manage access', async () => {
    auth.scopes = ['carecfg:read', 'carecfg:write'];
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText(/Live backup, database and GitHub checks require the system:manage permission/i)).toBeInTheDocument();
    expect(vi.mocked(apiClient.get).mock.calls.some(([path]) => path === '/admin/care/ops/backup/health')).toBe(false);
  });

  it('offers Retry when live diagnostics cannot load', async () => {
    vi.mocked(apiClient.get).mockImplementation(((path: string) => path.endsWith('/backup/health') ? Promise.reject(new Error('down')) : Promise.resolve(path.endsWith('/readiness') ? readiness : settings)) as never);
    renderPage(<BackupsHealthPage />);
    expect(await screen.findByText('Live diagnostics could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('has the standard icon Refresh in the header', async () => {
    renderPage(<BackupsHealthPage />);
    await screen.findByText('A restore test worked');
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(apiClient.get).mock.calls.filter(([p]) => p === '/admin/care/readiness').length).toBeGreaterThan(1));
    expect(vi.mocked(apiClient.get).mock.calls.filter(([p]) => p === '/admin/care/ops/backup/health').length).toBeGreaterThan(1);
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
