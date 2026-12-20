import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@shared/lib/api/client';
import { AppReleasesPage } from './GovernancePages';

vi.mock('./auth/useAuth', () => ({
  useAuth: () => ({ status: 'signedIn', user: { id: '1', name: 'Root', email: 'root@x.test', scopes: [], is_superadmin: true } }),
}));
vi.mock('./AppBuildsPanel', () => ({ AppBuildsPanel: () => null }));
vi.mock('@shared/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@shared/lib/api/client')>();
  return { ...actual, apiClient: { get: vi.fn() } };
});

const longNotes = 'This release changes how the app signs in and syncs visits offline. '.repeat(12);
const items = Array.from({ length: 23 }, (_, i) => ({
  id: `r${i + 1}`, platform: 'android', version: `1.0.${i + 1}`, min_supported_version: '1.0.0',
  download_path: null, release_notes: i === 0 ? longNotes : `Note ${i + 1}`, active: i === 0, published_at: '2026-12-01T10:00:00Z',
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><AppReleasesPage /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.mocked(apiClient.get).mockResolvedValue({ items } as never);
});

describe('Published policies list', () => {
  it('shows ten policies, not all of them, and says how many there are', async () => {
    renderPage();
    const nav = await screen.findByRole('navigation', { name: 'Published policy pages' });
    expect(within(nav).getByText('1 to 10 of 23 policies')).toBeInTheDocument();
    expect(screen.getByText('1.0.10')).toBeInTheDocument();
    expect(screen.queryByText('1.0.11')).not.toBeInTheDocument();
  });

  it('moves to the next page and back', async () => {
    renderPage();
    const nav = await screen.findByRole('navigation', { name: 'Published policy pages' });
    await userEvent.click(within(nav).getByRole('button', { name: 'Next' }));
    expect(within(nav).getByText('11 to 20 of 23 policies')).toBeInTheDocument();
    expect(screen.getByText('1.0.11')).toBeInTheDocument();
    expect(screen.queryByText('1.0.1')).not.toBeInTheDocument();
    await userEvent.click(within(nav).getByRole('button', { name: 'Previous' }));
    expect(within(nav).getByText('1 to 10 of 23 policies')).toBeInTheDocument();
  });

  it('caps long release notes and keeps the full text in the title', async () => {
    renderPage();
    await screen.findByRole('navigation', { name: 'Published policy pages' });
    const clipped = screen.getAllByTitle(longNotes.trim())[0] as HTMLElement;
    expect(clipped.textContent!.length).toBeLessThanOrEqual(120);
    expect(clipped.textContent).toMatch(/…$/);
  });

  it('shows no page controls when everything fits on one page', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({ items: items.slice(0, 4) } as never);
    renderPage();
    const nav = await screen.findByRole('navigation', { name: 'Published policy pages' });
    expect(within(nav).queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });
});
