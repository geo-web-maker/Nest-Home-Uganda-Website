import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PrivacyPage } from './PrivacyPage';
import { apiClient } from '../../../lib/api/client';
vi.mock('../../../lib/api/client', () => ({ apiClient: { get: vi.fn() } }));

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <PrivacyPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const body =
  '<p>Short intro.</p><h2>What we collect</h2><p>Name and phone.</p><h2>Your rights</h2><ul><li>Ask us to delete your data</li></ul>';

describe('PrivacyPage sections', () => {
  it('renders each h2 as its own section with the right content', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: '1', key: 'privacy', title: 'Privacy notice', body });
    setup();
    // The draft headings show while the page loads, so wait for text only the server sends.
    expect(await screen.findByText('Short intro.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What we collect' })).toBeInTheDocument();
    const rights = screen.getByRole('heading', { level: 2, name: 'Your rights' }).closest('section')!;
    // Scoped to the section: the breadcrumb and the page list have list items too.
    expect(within(rights).getByRole('listitem')).toHaveTextContent('Ask us to delete your data');
    expect(screen.queryByText(/<h2>/)).not.toBeInTheDocument();
  });
  it('adds an on-this-page list that links to each section', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: '1', key: 'privacy', title: 'Privacy notice', body });
    setup();
    await screen.findByText('Short intro.');
    const nav = await screen.findByRole('navigation', { name: 'On this page' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['What we collect', 'Your rights']);
    expect(links[0]).toHaveAttribute('href', '#s1');
    expect(document.getElementById('s1')).not.toBeNull();
  });
  it('omits the list when there is one section or none', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: '1', key: 'privacy', title: 'Privacy', body: '<h2>Only</h2><p>x</p>' });
    setup();
    await screen.findByRole('heading', { level: 2, name: 'Only' });
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
  });
  it('still shows plain-text content', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ id: '1', key: 'privacy', title: 'Privacy', body: 'Plain paragraph one.\n\nParagraph two.' });
    setup();
    expect(await screen.findByText('Paragraph two.')).toBeInTheDocument();
  });
});
