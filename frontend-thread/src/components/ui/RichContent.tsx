import { createElement } from 'react';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Renders the text of an article or page. The backend stores plain text or sanitised HTML
 * (tags: p br strong b em i u s h2 h3 h4 ul ol li blockquote a span hr). This renderer builds
 * React elements from that list only, so no raw HTML is ever injected.
 */

const TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li', 'blockquote', 'a', 'span', 'hr',
]);
const VOID = new Set(['br', 'hr']);
const TAG_LIKE = /<\/?[a-zA-Z!]/;
const LINK_OK = /^(https?:\/\/|mailto:|tel:|\/|#)/i;
const ALIGN = new Set(['left', 'center', 'right', 'justify']);
const COLOR = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/;

export type RichSection = { id: string; heading: string; nodes: ChildNode[] };
export type RichParts = { intro: ChildNode[]; sections: RichSection[] };

const canParse = () => typeof DOMParser !== 'undefined';

/** Text with tags, parsed into DOM nodes. Plain text becomes one paragraph per blank-line block. */
function toNodes(source: string): ChildNode[] {
  if (!canParse()) return [];
  const doc = new DOMParser().parseFromString(
    TAG_LIKE.test(source)
      ? source
      : source
          .split(/\n\s*\n/)
          .map((block) => block.trim())
          .filter(Boolean)
          .map((block) => `<p>${block.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`)
          .join(''),
    'text/html',
  );
  return Array.from(doc.body.childNodes);
}

function styleOf(element: Element): CSSProperties | undefined {
  const raw = element.getAttribute('style');
  if (!raw) return undefined;
  const style: CSSProperties = {};
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.split(':');
    const value = rest.join(':').trim();
    const key = name?.trim().toLowerCase();
    if (key === 'text-align' && ALIGN.has(value.toLowerCase())) style.textAlign = value.toLowerCase() as CSSProperties['textAlign'];
    else if (key === 'color' && COLOR.test(value)) style.color = value;
  }
  return Object.keys(style).length ? style : undefined;
}

function render(node: ChildNode, key: string): ReactNode {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;
  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  if (!TAGS.has(tag)) return Array.from(element.childNodes).map((child, i) => render(child, `${key}.${i}`));
  const props: Record<string, unknown> = { key };
  const style = styleOf(element);
  if (style) props.style = style;
  if (tag === 'a') {
    const href = (element.getAttribute('href') ?? '').trim();
    if (!LINK_OK.test(href)) return Array.from(element.childNodes).map((child, i) => render(child, `${key}.${i}`));
    props.href = href;
    if (/^https?:/i.test(href)) {
      props.target = '_blank';
      props.rel = 'noopener noreferrer';
    }
  }
  if (VOID.has(tag)) return createElement(tag, props);
  return createElement(tag, props, ...Array.from(element.childNodes).map((child, i) => render(child, `${key}.${i}`)));
}

export function RichNodes({ nodes, keyPrefix = 'n' }: { nodes: ChildNode[]; keyPrefix?: string }) {
  return <>{nodes.map((node, i) => render(node, `${keyPrefix}${i}`))}</>;
}

/** Splits the text at each top-level h2: what comes first is the intro, then one section per h2. */
export function splitRichSections(source: string): RichParts {
  const intro: ChildNode[] = [];
  const sections: RichSection[] = [];
  for (const node of toNodes(source)) {
    if (node.nodeType === 1 && (node as Element).tagName.toLowerCase() === 'h2') {
      const heading = (node.textContent ?? '').trim();
      sections.push({ id: `s${sections.length + 1}`, heading, nodes: [] });
    } else if (sections.length) sections[sections.length - 1]!.nodes.push(node);
    else intro.push(node);
  }
  return { intro, sections };
}

/** The whole text as flowing content. Empty or unparsable text renders nothing. */
export function RichContent({ text, className }: { text: string; className?: string }) {
  const nodes = toNodes(text);
  if (!nodes.length) return null;
  return (
    <div className={className}>
      <RichNodes nodes={nodes} />
    </div>
  );
}
