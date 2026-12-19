import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createQueryClient } from '../../../lib/queries/queryClient';
import { ApiError, apiClient } from '../../../lib/api/client';
import { AboutPage } from './AboutPage';

vi.mock('../../../components/site/Seo', () => ({ Seo: () => null }));
vi.mock('../../../lib/queries/site', () => ({
  useSiteSettings: () => ({
    data: {
      business: { phone: '0787 499 988', whatsapp: '256787499988', office: 'Kampala, Uganda' },
      site: { hero_images: { about: '/api/v1/public/media/abc' } },
    },
  }),
}));

function setup() {
  return render(
    <QueryClientProvider
      client={createQueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AboutPage', () => {
  it('renders the page hero and breadcrumb', () => {
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });
  it('shows the hero photo when the site settings have one', () => {
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByRole('img')).toBeInTheDocument();
  });
  it('requests both editable page blocks', async () => {
    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ id: '1', key: 'about_story', title: '', body: '<p>Block text</p>' });
    setup();
    expect(await screen.findAllByText('Block text')).toHaveLength(2);
    expect(get).toHaveBeenCalledWith('/public/pages/about_story', { params: { lang: 'en' } });
    expect(get).toHaveBeenCalledWith('/public/pages/about_credentials', { params: { lang: 'en' } });
  });
  it('renders editor HTML as markup, not as visible tags', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      id: '1',
      key: 'about_story',
      title: '',
      body: '<p>Hello <strong>there</strong></p>',
    });
    setup();
    expect((await screen.findAllByText('there'))[0]?.tagName).toBe('STRONG');
    expect(screen.queryByText(/<strong>/)).toBeNull();
  });
  it('treats an unpublished page (404) as empty, with no error and no credentials section', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'not_found', 'Page not found.'));
    setup();
    expect((await screen.findAllByRole('link', { name: /team/i })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Credentials and registration' })).toBeNull();
  });
  it('orders the page: story and credentials, promise, team, then the call band', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({
      id: '1',
      key: 'k',
      title: '',
      body: '<p>Block text</p>',
    });
    setup();
    await screen.findAllByText('Block text');
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual([
      'Our story',
      'Credentials and registration',
      'What we stand for',
      'Meet the team',
    ]);
  });
  it('announces a real server failure and offers a retry', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(500, 'http_error', 'Server error.'));
    setup();
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(screen.getAllByRole('button', { name: /try again|retry/i }).length).toBeGreaterThan(0);
  });
});
