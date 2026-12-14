import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiClient } from '@shared/lib/api/client';
import { ArchivePreview, ExportSectionPicker } from './ContentSections';

vi.mock('@shared/lib/api/client', () => ({ apiClient: { get: vi.fn() } }));

describe('ExportSectionPicker', () => {
  it('groups, searches and exports the chosen sections', async () => {
    vi.mocked(apiClient.get).mockResolvedValue([
      { id: 'services', group: 'Content', label: 'Services', description: 'Service pages', count: 8 },
      { id: 'team', group: 'Content', label: 'Team', description: 'Staff profiles', count: 3 },
      { id: 'settings.theme', group: 'Site settings', label: 'Theme', description: 'Colours and logo', count: 6 },
    ]);
    const onExport = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ExportSectionPicker disabled={false} onExport={onExport} />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByText('Export only some sections'));
    await user.type(screen.getByRole('searchbox'), 'staff');
    expect(screen.queryByText('Services')).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /Export selected \(1\)/ }));
    expect(onExport).toHaveBeenCalledWith(['team']);
  });
});

describe('ArchivePreview', () => {
  it('lists records, settings groups and the styling flag, and filters by search', async () => {
    render(<ArchivePreview data={{ counts: { services: 2, pages: 1 }, settings_groups: ['theme'], styles_included: true }} />);
    expect(screen.getByText('settings: theme')).toBeInTheDocument();
    expect(screen.getByText(/reference only/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox'), 'pages');
    expect(screen.queryByText('services')).not.toBeInTheDocument();
    expect(screen.getByText('pages')).toBeInTheDocument();
  });
});
