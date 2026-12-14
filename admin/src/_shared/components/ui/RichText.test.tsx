/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import { render, screen } from '@testing-library/react';
import { RichText, cleanHtml, isRichHtml } from './RichText';

describe('RichText', () => {
  it('renders plain text as paragraphs split on blank lines', () => {
    render(<RichText text={'One\n\nTwo'} />);
    expect(screen.getByText('One').tagName).toBe('P');
    expect(screen.getByText('Two').tagName).toBe('P');
  });
  it('splits plain article text on single line breaks when asked', () => {
    render(<RichText text={'One\nTwo'} splitOn="line" />);
    expect(screen.getAllByText(/One|Two/)).toHaveLength(2);
  });
  it('renders editor HTML and removes scripts, handlers and unsafe links', () => {
    const { container } = render(
      <RichText text={'<h2>Hi</h2><p onclick="x()">Body <strong>bold</strong><script>window.hacked=1</script></p><a href="javascript:alert(1)">bad</a>'} />,
    );
    expect(screen.getByRole('heading', { name: 'Hi' })).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('[onclick]')).toBeNull();
    expect(container.querySelector('a')?.getAttribute('href')).toBeNull();
  });
  it('detects markup', () => {
    expect(isRichHtml('<p>x</p>')).toBe(true);
    expect(isRichHtml('a < b and c > d')).toBe(false);
    expect(cleanHtml('<p style="color: #123456; position: fixed">x</p>')).toContain('color');
  });
});
