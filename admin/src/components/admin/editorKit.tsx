import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './RichTextEditor.module.css';

/** Brand colours offered for text and highlight. Hex values are kept as written. */
export const PALETTE = [
  { name: 'Forest', value: '#0B2E2A' },
  { name: 'Leaf', value: '#08675F' },
  { name: 'Gold', value: '#F8991E' },
  { name: 'Grey', value: '#47615E' },
  { name: 'Red', value: '#B3261E' },
];
export const HIGHLIGHTS = [
  { name: 'Mint', value: '#DDF0EC' },
  { name: 'Sun', value: '#FDE9C8' },
];

/** Plain text (blank-line paragraphs) becomes paragraphs so older content opens correctly. */
export function toEditorHtml(value: string): string {
  if (!value.trim()) return '';
  if (/<\/?[a-z]/i.test(value)) return value;
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return value
    .split(/\n\s*\n/)
    .map((paragraph) => `<p>${escape(paragraph.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

const linkExtension = Link.configure({
  openOnClick: false,
  autolink: true,
  HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
});

export const fullExtensions = [
  StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: false, underline: false, code: false, codeBlock: false }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  Underline,
  linkExtension,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
];

/** Short text: paragraphs with bold, italic, underline and links only. */
export function inlineExtensions(multiline: boolean) {
  return [
    StarterKit.configure({
      heading: false,
      blockquote: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      horizontalRule: false,
      strike: false,
      code: false,
      codeBlock: false,
      hardBreak: multiline ? undefined : false,
      link: false,
      underline: false,
    }),
    Underline,
    linkExtension,
  ];
}

/** Whether a link address is one the public site accepts. */
export const isSafeHref = (href: string) => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href);

const ICONS = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M19 4h-9M14 20H5M15 4 9 20',
  underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 21h16',
  strike: 'M16 4H9a3 3 0 0 0-2.8 4M14 12a4 4 0 0 1 0 8H6M4 12h16',
  left: 'M3 6h18M3 12h12M3 18h16',
  center: 'M3 6h18M6 12h12M4 18h16',
  right: 'M3 6h18M9 12h12M5 18h16',
  bullets: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  numbers: 'M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1',
  quote: 'M5 17c0-4 1-7 4-8M5 17h4v-4H5zM15 17c0-4 1-7 4-8M15 17h4v-4h-4z',
  link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
  line: 'M3 12h18',
  clear: 'M4 7V4h16v3M9 20h6M12 4v7M5 19 19 5',
  colour: 'M6 16 12 4l6 12M8.5 11h7',
  highlight: 'm9 11-6 6v3h9l3-3M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4',
  chevron: 'm6 9 6 6 6-6',
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

type ToolProps = { icon: IconName; label: string; run: () => void; active?: boolean; disabled?: boolean };

/** Square icon button. Keeps the editor selection by not taking focus on press. */
export function Tool({ icon, label, run, active = false, disabled = false }: ToolProps) {
  return (
    <button
      type="button"
      className={active ? `${styles.tool} ${styles.on}` : styles.tool}
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={run}
    >
      <Icon name={icon} />
    </button>
  );
}

export const Divider = () => <span className={styles.divider} role="separator" aria-orientation="vertical" />;
export const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={styles.group} role="group" aria-label={label}>{children}</div>
);

type SwatchProps = {
  icon: IconName;
  label: string;
  options: { name: string; value: string }[];
  current?: string;
  resetLabel: string;
  disabled?: boolean;
  onPick: (value: string | null) => void;
};

/** A button that opens a small panel of colour swatches. */
export function SwatchMenu({ icon, label, options, current, resetLabel, disabled, onPick }: SwatchProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (value: string | null) => { onPick(value); setOpen(false); };
  return (
    <div className={styles.swatchBox} ref={box}>
      <button
        type="button"
        className={styles.tool}
        aria-label={label}
        title={label}
        aria-haspopup="true"
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={icon} />
        <span className={styles.bar} style={{ background: current || 'transparent' }} />
      </button>
      {open ? (
        <div className={styles.swatchPanel} role="group" aria-label={label}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={current?.toLowerCase() === option.value.toLowerCase() ? `${styles.swatch} ${styles.on}` : styles.swatch}
              style={{ background: option.value }}
              aria-label={option.name}
              title={option.name}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option.value)}
            />
          ))}
          <button type="button" className={styles.swatchReset} onMouseDown={(event) => event.preventDefault()} onClick={() => pick(null)}>
            {resetLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
