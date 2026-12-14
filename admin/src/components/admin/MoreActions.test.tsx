import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MoreActions } from './MoreActions';

afterEach(cleanup);

describe('MoreActions', () => {
  it('shows only the toggle until it is opened, and says whether it is open', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);

    const toggle = screen.getByRole('button', { name: 'More' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', screen.getByRole('group', { name: 'More actions' }).id);
    expect(screen.getByRole('button', { name: 'Rename' })).toBeInTheDocument();
  });

  it('runs the chosen action once and closes', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MoreActions actions={[{ label: 'Rename', onSelect }, { label: 'Delete', onSelect: vi.fn(), danger: true }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('button', { name: 'Rename' }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('keeps disabled actions visible but inert', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MoreActions actions={[{ label: 'Delete', onSelect, disabled: true }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    const item = screen.getByRole('button', { name: 'Delete' });
    expect(item).toBeDisabled();
    await user.click(item);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('closes on Escape and puts focus back on the toggle', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    screen.getByRole('button', { name: 'Rename' }).focus();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
  });

  it('portals the menu outside its action row so it cannot resize neighbouring actions', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <div data-testid="action-row">
        <button type="button">Primary action</button>
        <MoreActions actions={[{ label: 'Receipt', onSelect: vi.fn() }]} />
      </div>,
    );
    const row = screen.getByTestId('action-row');
    const childCount = row.childElementCount;
    await user.click(screen.getByRole('button', { name: 'More' }));
    const panel = screen.getByRole('group', { name: 'More actions' });
    expect(panel).toHaveAttribute('data-dismiss-on-escape', 'true');
    expect(row.childElementCount).toBe(childCount);
    expect(container.contains(panel)).toBe(false);
  });

  it('can be labelled for the page it is on', () => {
    render(<MoreActions label="More actions for Asha" actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);
    expect(screen.getByRole('button', { name: 'More actions for Asha' })).toBeInTheDocument();
  });

  it('passes its size to the toggle and the items', async () => {
    const user = userEvent.setup();
    render(<MoreActions size="compact" actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);

    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('data-size', 'compact');
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: 'Rename' })).toHaveAttribute('data-size', 'compact');
  });

  it('renders nothing when there are no actions', () => {
    const { container } = render(<MoreActions actions={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
