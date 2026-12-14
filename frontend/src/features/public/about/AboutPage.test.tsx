import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createQueryClient } from '../../../lib/queries/queryClient';
import { apiClient } from '../../../lib/api/client';
import { AboutPage } from './AboutPage';

vi.mock('../../../components/site/Seo', () => ({ Seo: () => null }));

// Test setup pins the site settings to the built-in defaults; these tests supply their own.
const site = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('../../../lib/queries/site', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/queries/site')>();
  return { ...actual, useSiteSettings: () => ({ data: site.data ?? actual.DEFAULT_SITE }) };
});
afterEach(() => {
  site.data = undefined;
});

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
  it('shows the photo slot with accessible description', () => {
    vi.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByRole('img')).toBeInTheDocument();
  });
  it('requests both editable page blocks', async () => {
    const get = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({ id: '1', key: 'about_story', title: '', body: '' });
    setup();
    expect(await screen.findAllByText('client to supply')).toHaveLength(2);
    expect(get).toHaveBeenCalledWith('/public/pages/about_story', { params: { lang: 'en' } });
    expect(get).toHaveBeenCalledWith('/public/pages/about_credentials', { params: { lang: 'en' } });
  });
  it('announces a content query error', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('error'));
    setup();
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
  });
  it('hides mission, vision and values until an administrator adds them', async () => {
    site.data = { business: { phone: '1', whatsapp: '1', office: 'x' }, about: { mission: '', vision: '', values: [] } };
    vi.spyOn(apiClient, 'get').mockResolvedValue({ id: '1', key: 'k', title: '', body: '' });
    setup();
    await screen.findAllByText('client to supply');
    expect(screen.queryByRole('heading', { name: 'Our mission' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Our values' })).not.toBeInTheDocument();
  });
  it('shows mission, vision and values from the admin settings', async () => {
    site.data = {
      business: { phone: '1', whatsapp: '1', office: 'x' },
      about: { mission: 'Care at home.', vision: 'Every home cared for.', values: [{ title: 'Dignity', text: 'Always.' }] },
    };
    vi.spyOn(apiClient, 'get').mockResolvedValue({ id: '1', key: 'k', title: '', body: '' });
    setup();
    expect(await screen.findByText('Care at home.')).toBeInTheDocument();
    expect(screen.getByText('Every home cared for.')).toBeInTheDocument();
    expect(screen.getByText('Dignity')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our mission' })).toBeInTheDocument();
  });
});
