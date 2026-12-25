import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Button } from '@shared/components/ui/Button';
import { DataTable } from './DataTable';

type Row = { id: string; name: string; phone: string };
const ROWS: Row[] = [
  { id: '1', name: 'Grace', phone: '0787 000 111' },
  { id: '2', name: 'Peter', phone: '0787 000 222' },
];
const COLUMNS = [
  { key: 'name', header: 'Name', cell: (r: Row) => r.name },
  { key: 'phone', header: 'Phone', cell: (r: Row) => r.phone },
  { key: 'act', header: 'Action', cell: () => <button>Call</button> },
];
const LABELS = { caption: 'Enquiries', loading: 'Loading enquiries', empty: 'No enquiries yet' };

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

function setup(props: Partial<React.ComponentProps<typeof DataTable<Row>>> = {}) {
  return render(
    <MemoryRouter>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <DataTable<Row>
                columns={COLUMNS}
                rows={ROWS}
                getRowKey={(r) => r.id}
                labels={LABELS}
                {...props}
              />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('DataTable', () => {
  it('renders a named table with a header cell per column and a row per item', () => {
    setup();
    const table = screen.getByRole('table', { name: 'Enquiries' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Name', 'Phone', 'Action']);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('Peter')).toBeInTheDocument();
  });

  it('gives every cell except the first a label for the phone card layout', () => {
    setup();
    expect(screen.getByText('Grace')).not.toHaveAttribute('data-label');
    expect(screen.getByText('0787 000 111')).toHaveAttribute('data-label', 'Phone');
  });

  it('marks only the explicitly configured list, fixture record, and record link', () => {
    setup({ guideList: true, guideRecordKey: '1', getRowHref: (row) => `/enquiries/${row.id}` });
    const list = document.querySelector('[data-guide="admin.list"]');
    const grace = screen.getByRole('row', { name: /Grace/ });
    const peter = screen.getByRole('row', { name: /Peter/ });
    expect(list).toContainElement(screen.getByRole('table', { name: 'Enquiries' }));
    expect(grace).toHaveAttribute('data-guide', 'admin.record');
    expect(screen.getByRole('link', { name: 'Grace' })).toHaveAttribute('data-guide', 'admin.action');
    expect(peter).not.toHaveAttribute('data-guide');
    expect(screen.getByRole('link', { name: 'Peter' })).not.toHaveAttribute('data-guide');
  });

  it('makes no row clickable without getRowHref', async () => {
    setup();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(screen.getByText('0787 000 111'));
    expect(screen.getByTestId('where')).toHaveTextContent('/');
  });

  it('links the first cell and opens the detail screen on a row click', async () => {
    setup({ getRowHref: (r) => `/enquiries/${r.id}` });
    expect(screen.getByRole('link', { name: 'Grace' })).toHaveAttribute(
      'href',
      '/enquiries/1',
    );
    await userEvent.click(screen.getByText('0787 000 222'));
    expect(screen.getByTestId('where')).toHaveTextContent('/enquiries/2');
  });

  it('does not open the row when a button inside it is clicked', async () => {
    setup({ getRowHref: (r) => `/enquiries/${r.id}` });
    const [firstCall] = screen.getAllByRole('button', { name: 'Call' });
    await userEvent.click(firstCall as HTMLElement);
    expect(screen.getByTestId('where')).toHaveTextContent('/');
  });

  it('shows a loading status instead of rows while loading with no data', () => {
    setup({ rows: [], loading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Loading enquiries');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('shows the empty message when there are no rows', () => {
    setup({ rows: [] });
    expect(screen.getByText('No enquiries yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('DataTable row actions', () => {
  it('draws shared Buttons in cells at the compact size, so a row is not taller than its text', () => {
    setup({
      columns: [
        { key: 'name', header: 'Name', cell: (r: Row) => r.name },
        {
          key: 'act',
          header: 'Action',
          cell: (r: Row) => (
            <>
              <Button variant="outline">Review {r.name}</Button>
              <Button variant="outline" href={`/x/${r.id}`}>
                Open {r.name}
              </Button>
            </>
          ),
        },
      ],
    });
    expect(screen.getByRole('button', { name: 'Review Grace' })).toHaveAttribute('data-size', 'compact');
    expect(screen.getByRole('link', { name: 'Open Peter' })).toHaveAttribute('data-size', 'compact');
  });

  it('does not shrink a Button that is outside the table', () => {
    setup();
    render(
      <MemoryRouter>
        <Button>Outside</Button>
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Outside' })).toHaveAttribute('data-size', 'default');
  });
});
