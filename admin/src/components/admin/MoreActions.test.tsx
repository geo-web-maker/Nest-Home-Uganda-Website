import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    expect(screen.queryByRole('menuitem', { name: 'Rename' })).not.toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', screen.getByRole('menu', { name: 'More actions' }).id);
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toBeInTheDocument();
  });

  it('runs the chosen action once and closes', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MoreActions actions={[{ label: 'Rename', onSelect }, { label: 'Delete', onSelect: vi.fn(), danger: true }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('keeps disabled actions visible but inert', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MoreActions actions={[{ label: 'Delete', onSelect, disabled: true }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    const item = screen.getByRole('menuitem', { name: 'Delete' });
    expect(item).toBeDisabled();
    await user.click(item);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('closes on Escape and puts focus back on the toggle', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    screen.getByRole('menuitem', { name: 'Rename' }).focus();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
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
    const panel = screen.getByRole('menu', { name: 'More actions' });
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
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveAttribute('data-size', 'compact');
  });

  it('gives the menu real roles and moves focus into it', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }, { label: 'Delete', onSelect: vi.fn(), danger: true }]} />);

    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-haspopup', 'menu');
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
  });

  it('moves between items with the arrow keys, wrapping at both ends, and Home and End', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[
      { label: 'Rename', onSelect: vi.fn() },
      { label: 'Archive', onSelect: vi.fn(), disabled: true },
      { label: 'Delete', onSelect: vi.fn(), danger: true },
    ]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus(); // the disabled row is skipped
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('menuitem', { name: 'Rename' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus();
  });

  it('puts a divider before the danger item and closes on Tab with focus back on the toggle', async () => {
    const user = userEvent.setup();
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }, { label: 'Delete', onSelect: vi.fn(), danger: true }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    await user.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More' })).toHaveFocus();
  });

  it('opens upward when there is no room below the toggle, and follows it when the window resizes', async () => {
    const user = userEvent.setup();
    const innerHeight = vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    const offsetHeight = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(190);
    let bottom = 570;
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ top: bottom - 40, bottom, left: 0, right: 100, width: 100, height: 40, x: 0, y: bottom - 40, toJSON: () => ({}) }) as DOMRect,
    );
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);

    await user.click(screen.getByRole('button', { name: 'More' }));
    const panel = screen.getByRole('menu', { name: 'More actions' });
    // above the toggle: toggle top (530) - gap (8) - panel height (190)
    expect(panel.style.getPropertyValue('--menu-top')).toBe('332px');

    bottom = 200; // the page scrolled: now there is room below
    fireEvent(window, new Event('resize'));
    expect(panel.style.getPropertyValue('--menu-top')).toBe('208px');

    innerHeight.mockRestore();
    offsetHeight.mockRestore();
    rect.mockRestore();
  });

  it('closes when its toggle scrolls out of view', async () => {
    const user = userEvent.setup();
    let top = 100;
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ top, bottom: top + 40, left: 0, right: 100, width: 100, height: 40, x: 0, y: top, toJSON: () => ({}) }) as DOMRect,
    );
    render(<MoreActions actions={[{ label: 'Rename', onSelect: vi.fn() }]} />);
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    top = -200;
    fireEvent.scroll(window);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    rect.mockRestore();
  });

  it('renders nothing when there are no actions', () => {
    const { container } = render(<MoreActions actions={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
