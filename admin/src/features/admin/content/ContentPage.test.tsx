import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '@shared/lib/api/client';
import { beforeEach, vi } from 'vitest';
import { ContentPage } from './ContentPage';
vi.mock('@shared/lib/api/client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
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
});
