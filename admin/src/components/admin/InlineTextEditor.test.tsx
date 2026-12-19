import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { InlineTextEditor, toInlineValue } from './InlineTextEditor';

const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} }) as unknown as DOMRectList;
Range.prototype.getClientRects = rects;
Range.prototype.getBoundingClientRect = () => new DOMRect();
Element.prototype.getClientRects = rects;

describe('toInlineValue', () => {
  it('drops the wrapper of a single paragraph and keeps several', () => {
    expect(toInlineValue('<p>One <strong>two</strong></p>')).toBe('One <strong>two</strong>');
    expect(toInlineValue('<p>A</p><p>B</p>')).toBe('<p>A</p><p>B</p>');
  });
});

describe('InlineTextEditor', () => {
  it('hides formatting until opened and reports typed text', async () => {
    const onChange = vi.fn();
    render(<InlineTextEditor label="Title" value="" onChange={onChange} />);
    expect(screen.queryByRole('button', { name: 'Bold' })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Show formatting' }));
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title' }), 'Hello');
    expect(onChange).toHaveBeenLastCalledWith('Hello');
  });
});
