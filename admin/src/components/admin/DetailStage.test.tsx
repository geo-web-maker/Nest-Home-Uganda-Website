import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetailStage } from './DetailStage';

afterEach(cleanup);

describe('DetailStage', () => {
  it('puts Back before the content and calls onBack', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    render(<DetailStage onBack={onBack} backLabel="Back to users"><p>Reset password form</p></DetailStage>);

    const back = screen.getByRole('button', { name: 'Back to users' });
    const content = screen.getByText('Reset password form');
    expect(back.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('scrolls itself into view when it opens', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<DetailStage onBack={vi.fn()}>content</DetailStage>);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('records its width so the CSS can cap a short form', () => {
    const { container } = render(<DetailStage onBack={vi.fn()} width="wide">content</DetailStage>);
    expect(container.firstElementChild).toHaveAttribute('data-width', 'wide');
  });
});
