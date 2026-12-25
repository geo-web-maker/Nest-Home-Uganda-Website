import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ArticlePage } from './ArticlePage';
import { apiClient } from '../../../lib/api/client';
vi.mock('../../../lib/api/client', () => ({ apiClient: { get: vi.fn() } }));

describe('ArticlePage rich text', () => {
  it('shows formatted care tips instead of raw tags', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({
      id: '1',
      slug: 'hand-washing',
      title: 'Hand washing',
      body: '<p>Wash for <strong>20 seconds</strong>.</p><ol><li>Wet</li><li>Soap</li></ol>',
      image_media_id: null,
      published_at: null,
    });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/faq/hand-washing']}>
          <Routes>
            <Route path="/faq/:slug" element={<ArticlePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('20 seconds')).toBeInTheDocument();
    // Only the article body: the breadcrumb is a list too.
    expect(within(screen.getByRole('article')).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText(/<strong>/)).toBeNull();
  });
});
