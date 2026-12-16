import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '@shared/lib/api/client';
import { beforeEach, vi } from 'vitest';
import { ContentPage } from './ContentPage';
vi.mock('@shared/lib/api/client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock('../auth/useAuth', () => ({
  useAuth: () => ({
    user: {
      id: 'u',
      name: 'Editor',
      email: 'editor@example.invalid',
      scopes: ['content:read', 'content:write', 'content:publish'],
      is_superadmin: false,
    },
  }),
}));
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ContentPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
describe('ContentPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders content manager tabs', () => {
    setup();
    expect(screen.getByRole('tab', { name: 'Services' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Media' })).not.toBeInTheDocument();
  });
  it('loads and displays service records', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [
        { id: 's', slug: 'care', name: { en: 'Care service' }, published: true, sort_order: 1 },
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });
    setup();
    expect(await screen.findByText('Care service')).toBeInTheDocument();
  });
  it('opens content in a standalone editor with image upload fields', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [
        { id: 's', slug: 'care', name: { en: 'Care service' }, published: true, sort_order: 1 },
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });
    setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(screen.getByRole('heading', { name: 'Edit item' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
    expect(screen.getByText('Hero image')).toBeInTheDocument();
    expect(screen.getByText('Thumbnail image')).toBeInTheDocument();
  });
  it('shows an empty state when the selected tab has no entries', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    setup();
    expect(await screen.findByText('No content found.')).toBeInTheDocument();
  });
  it('announces list errors', async () => {
    vi.mocked(apiClient.get).mockRejectedValueOnce(new Error('offline'));
    setup();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
  it('publishes or unpublishes a row in one click', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      items: [{ id: 's', slug: 'care', name: { en: 'Care service' }, published: true, sort_order: 1 }],
    });
    vi.mocked(apiClient.patch).mockResolvedValue({});
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Unpublish' }));
    await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith('/admin/services/s', { published: false }));
  });
  it('moves a row down by renumbering the affected rows', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      items: [
        { id: 'a', slug: 'a', name: { en: 'Alpha' }, published: true, sort_order: 1 },
        { id: 'b', slug: 'b', name: { en: 'Beta' }, published: true, sort_order: 2 },
      ],
    });
    vi.mocked(apiClient.patch).mockResolvedValue({});
    setup();
    await screen.findByText('Alpha');
    fireEvent.click(screen.getAllByRole('button', { name: 'More' })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move down' }));
    await waitFor(() => {
      expect(apiClient.patch).toHaveBeenCalledWith('/admin/services/b', { sort_order: 1 });
      expect(apiClient.patch).toHaveBeenCalledWith('/admin/services/a', { sort_order: 2 });
    });
  });
  it('keeps Delete in the More menu, away from the everyday actions', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      items: [{ id: 's', slug: 'care', name: { en: 'Care service' }, published: true, sort_order: 1 }],
    });
    setup();
    await screen.findByText('Care service');
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toBeInTheDocument();
  });
});
