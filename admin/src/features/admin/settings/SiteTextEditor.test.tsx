import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@shared/lib/api/client';
import { SiteTextEditor } from './SiteTextEditor';

vi.mock('@shared/lib/api/client', () => ({
  apiClient: { get: vi.fn(), patch: vi.fn() },
}));

function setup(overrides: Record<string, string> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(apiClient.get).mockResolvedValue({
    'site.about.title': 'Care that treats your family as ours.',
    'site.home.stepsRule': 'How it works',
  });
  const patch = vi.mocked(apiClient.patch).mockResolvedValue([]);
  render(
    <QueryClientProvider client={client}>
      <SiteTextEditor overrides={overrides} canWrite />
    </QueryClientProvider>,
  );
  return patch;
}

describe('SiteTextEditor', () => {
  it('groups text by page and saves only edited entries, dropping cleared ones', async () => {
    const patch = setup({ 'site.home.stepsRule': 'Old' });
    const user = userEvent.setup();
    const search = await screen.findByRole('searchbox');
    await user.type(search, 'title');
    const box = await screen.findByPlaceholderText('Care that treats your family as ours.');
    await user.type(box, 'We care.');
    await user.clear(search);
    await user.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(patch.mock.calls[0]?.[0]).toBe('/admin/settings/text');
    expect(patch.mock.calls[0]?.[1]).toEqual({
      overrides: { 'site.home.stepsRule': 'Old', 'site.about.title': 'We care.' },
    });
  });
});
