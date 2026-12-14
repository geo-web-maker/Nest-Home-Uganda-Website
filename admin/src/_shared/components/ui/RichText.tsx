/* GENERATED from frontend/src. Edit there, then run: node scripts/sync-admin-shared.mjs */
import DOMPurify from 'dompurify';
import { useMemo } from 'react';

const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'a', 'span', 'hr'];
const ALLOWED_ATTR = ['href', 'target', 'rel', 'style'];

/** True when text from the admin editor holds markup rather than blank-line separated paragraphs. */
export function isRichHtml(value: string): boolean {
  return /<\/?[a-z]/i.test(value);
}

/** Cleans editor HTML a second time in the browser (the server already cleaned it). */
export function cleanHtml(value: string): string {
  return DOMPurify.sanitize(value, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false });
}

type Props = { text: string; className?: string; splitOn?: 'blank' | 'line' };

/**
 * Renders admin-written long text: sanitised HTML when it has markup, otherwise one paragraph per blank line.
 */
export function RichText({ text, className, splitOn = 'blank' }: Props) {
  const html = useMemo(() => (isRichHtml(text) ? cleanHtml(text) : null), [text]);
  if (html !== null) return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
  const paragraphs = text.split(splitOn === 'line' ? /\n/ : /\n\s*\n/).map((item) => item.trim()).filter(Boolean);
  return (
    <div className={className}>
      {paragraphs.map((paragraph, index) => (
        <p key={`${index}-${paragraph}`}>{paragraph}</p>
      ))}
    </div>
  );
}
