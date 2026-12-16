import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SeasonalLayer } from './SeasonalLayer';
import type { SeasonalActive } from '../../lib/seasonal';

const active = (over: Partial<SeasonalActive> = {}): SeasonalActive => ({
  id: 'christmas', name: 'Christmas', colours: {}, banner: 'Merry Christmas', decor: 'snow', ...over,
});

describe('SeasonalLayer', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('renders nothing without an active theme', () => {
    const { container } = render(<SeasonalLayer active={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the greeting and hides it for the session once dismissed', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SeasonalLayer active={active()} />);
    expect(screen.getByRole('region', { name: 'Seasonal greeting' })).toHaveTextContent('Merry Christmas');
    await user.click(screen.getByRole('button', { name: 'Dismiss greeting' }));
    expect(screen.queryByText('Merry Christmas')).not.toBeInTheDocument();
    rerender(<SeasonalLayer active={active()} />);
    expect(screen.queryByText('Merry Christmas')).not.toBeInTheDocument();
  });

  it('shows no banner when the text is empty', () => {
    render(<SeasonalLayer active={active({ banner: '  ' })} />);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('draws decorations that are hidden from assistive technology', () => {
    const { container, rerender } = render(<SeasonalLayer active={active({ decor: 'hearts' })} />);
    const field = container.querySelector('[data-decor="hearts"]');
    expect(field).toHaveAttribute('aria-hidden', 'true');
    expect(field?.querySelectorAll('span').length).toBeGreaterThan(5);
    rerender(<SeasonalLayer active={active({ decor: 'lights' })} />);
    expect(container.querySelector('[data-decor]')).toBeNull();
    expect(container.querySelectorAll('[aria-hidden="true"] i').length).toBeGreaterThan(5);
    rerender(<SeasonalLayer active={active({ decor: 'none' })} />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});
