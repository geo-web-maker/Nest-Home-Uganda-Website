import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('renders the title as the h1', () => {
    render(<PageHeader title="Enquiries" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Enquiries' })).toBeInTheDocument();
  });

  it('shows the subtitle and actions only when given', () => {
    const { rerender } = render(<PageHeader title="Enquiries" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(
      <PageHeader title="Enquiries" subtitle="All requests" actions={<button>Add</button>} />,
    );
    expect(screen.getByText('All requests')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});

describe('PageHeader back button', () => {
  it('shows Back before the title only when asked, and calls onBack', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const onBack = vi.fn();
    const { rerender } = render(<PageHeader title="Manzi" />);
    expect(screen.queryByRole('button', { name: /back/i })).not.toBeInTheDocument();

    rerender(<PageHeader title="Manzi" onBack={onBack} backLabel="Back to enquiries" />);
    const back = screen.getByRole('button', { name: 'Back to enquiries' });
    const title = screen.getByRole('heading', { name: 'Manzi' });
    expect(back.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.setup().click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('PageHeader refresh', () => {
  it('shows the icon-only Refresh as the last action and calls onRefresh', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const onRefresh = vi.fn();
    render(<PageHeader title="Alerts" actions={<button>Add</button>} onRefresh={onRefresh} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Add', 'Refresh']);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('shows no Refresh unless onRefresh is given', () => {
    render(<PageHeader title="Alerts" />);
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
  });

  it('blocks Refresh while refreshing or when disabled', () => {
    const { rerender } = render(<PageHeader title="Alerts" onRefresh={() => {}} refreshing />);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    rerender(<PageHeader title="Alerts" onRefresh={() => {}} refreshDisabled />);
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
  });
});
