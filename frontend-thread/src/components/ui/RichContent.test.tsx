import { render, screen } from '@testing-library/react';
import { RichContent, splitRichSections } from './RichContent';

describe('RichContent', () => {
  it('renders plain text as one paragraph per blank-line block', () => {
    const { container } = render(<RichContent text={'First line.\n\nSecond block.'} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
  });
  it('renders allowed tags instead of showing them as text', () => {
    render(<RichContent text="<h2>Title</h2><p>Some <strong>bold</strong> text</p><ul><li>One</li></ul>" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Title' })).toBeInTheDocument();
    expect(screen.getByText('bold').tagName).toBe('STRONG');
    expect(screen.getByRole('listitem')).toHaveTextContent('One');
    expect(screen.queryByText(/<strong>/)).not.toBeInTheDocument();
  });
  it('drops tags and attributes that are not allowed', () => {
    const { container } = render(
      <RichContent text={'<p onclick="x()">Hi<img src="x" onerror="x()"></p><script>window.hacked=1</script>'} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('p')?.getAttribute('onclick')).toBeNull();
  });
  it('removes unsafe links but keeps their text', () => {
    const { container } = render(<RichContent text={'<p><a href="javascript:alert(1)">Click</a></p>'} />);
    expect(container.querySelector('a')).toBeNull();
    expect(screen.getByText('Click')).toBeInTheDocument();
  });
  it('opens external links in a new tab safely', () => {
    render(<RichContent text={'<p><a href="https://example.org">Out</a></p>'} />);
    const link = screen.getByRole('link', { name: 'Out' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
  it('keeps only text-align and colour from a style', () => {
    const { container } = render(
      <RichContent text={'<p style="text-align:center;position:fixed;color:#aa0000">x</p>'} />,
    );
    const style = (container.querySelector('p') as HTMLElement).style;
    expect(style.textAlign).toBe('center');
    expect(style.position).toBe('');
  });
});

describe('splitRichSections', () => {
  it('puts text before the first heading in the intro and one section per h2', () => {
    const parts = splitRichSections('<p>Intro</p><h2>One</h2><p>A</p><h2>Two</h2><p>B</p><p>C</p>');
    expect(parts.intro).toHaveLength(1);
    expect(parts.sections.map((s) => s.heading)).toEqual(['One', 'Two']);
    expect(parts.sections[1]!.nodes).toHaveLength(2);
    expect(parts.sections.map((s) => s.id)).toEqual(['s1', 's2']);
  });
  it('returns an empty result for empty text', () => {
    expect(splitRichSections('')).toEqual({ intro: [], sections: [] });
  });
});
