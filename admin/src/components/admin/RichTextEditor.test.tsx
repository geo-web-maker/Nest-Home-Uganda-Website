import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RichTextEditor, toEditorHtml } from './RichTextEditor';

// jsdom has no layout; ProseMirror asks for rectangles when it scrolls the caret into view.
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} }) as unknown as DOMRectList;
Range.prototype.getClientRects = rects;
Range.prototype.getBoundingClientRect = () => new DOMRect();
Element.prototype.getClientRects = rects;

describe('toEditorHtml', () => {
  it('turns plain text into escaped paragraphs and keeps existing markup', () => {
    expect(toEditorHtml('One & two\n\nThree')).toBe('<p>One &amp; two</p><p>Three</p>');
    expect(toEditorHtml('<p>Done</p>')).toBe('<p>Done</p>');
    expect(toEditorHtml('  ')).toBe('');
  });
});

describe('RichTextEditor', () => {
  it('offers the formatting controls and reports typed text as HTML', async () => {
    const onChange = vi.fn();
    render(<RichTextEditor label="Body" value="" onChange={onChange} />);
    for (const name of ['Bold', 'Italic', 'Underline', 'Link', 'Bulleted list', 'Align centre', 'Clear formatting'])
      expect(await screen.findByRole('button', { name })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Text colour' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Text style' })).toBeInTheDocument();
    const box = await screen.findByRole('textbox', { name: 'Body' });
    await userEvent.type(box, 'Hello');
    expect(onChange).toHaveBeenLastCalledWith('<p>Hello</p>');
  });
});
