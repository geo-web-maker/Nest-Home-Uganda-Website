import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useState } from 'react';
import styles from './RichTextEditor.module.css';

/** Brand colours offered for text and highlight. Hex values are kept as written. */
const PALETTE = [
  { name: 'Forest', value: '#0B2E2A' },
  { name: 'Leaf', value: '#08675F' },
  { name: 'Gold', value: '#F8991E' },
  { name: 'Grey', value: '#47615E' },
  { name: 'Red', value: '#B3261E' },
];
const HIGHLIGHTS = [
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

type Props = {
  label: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
};

/** Full text editor for page and article text: headings, styles, colour, alignment, lists, quotes and links. */
export function RichTextEditor({ label, value, onChange, disabled = false }: Props) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('https://');
  const editor = useEditor({
    editable: !disabled,
    immediatelyRender: false,
    content: toEditorHtml(value),
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: false, underline: false, code: false, codeBlock: false }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Underline,
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
    ],
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : current.getHTML()),
    editorProps: { attributes: { 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' } },
  });
  if (!editor) return null;
  const btn = (name: string, run: () => void, active = false, title = name) => (
    <button
      type="button"
      className={active ? `${styles.btn} ${styles.on}` : styles.btn}
      aria-pressed={active}
      aria-label={title}
      title={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={run}
    >
      {name}
    </button>
  );
  const chain = () => editor.chain().focus();
  const heading = editor.isActive('heading', { level: 2 })
    ? '2'
    : editor.isActive('heading', { level: 3 })
      ? '3'
      : editor.isActive('heading', { level: 4 })
        ? '4'
        : '0';
  return (
    <div className={styles.wrap}>
      <span className={styles.label}>{label}</span>
      <div className={styles.toolbar} role="toolbar" aria-label={`${label} formatting`}>
        {btn('Undo', () => chain().undo().run())}
        {btn('Redo', () => chain().redo().run())}
        <select
          aria-label="Text style"
          className={styles.select}
          value={heading}
          disabled={disabled}
          onChange={(event) => {
            const level = Number(event.target.value);
            if (level === 0) chain().setParagraph().run();
            else chain().setHeading({ level: level as 2 | 3 | 4 }).run();
          }}
        >
          <option value="0">Paragraph</option>
          <option value="2">Heading</option>
          <option value="3">Subheading</option>
          <option value="4">Small heading</option>
        </select>
        {btn('B', () => chain().toggleBold().run(), editor.isActive('bold'), 'Bold')}
        {btn('I', () => chain().toggleItalic().run(), editor.isActive('italic'), 'Italic')}
        {btn('U', () => chain().toggleUnderline().run(), editor.isActive('underline'), 'Underline')}
        {btn('S', () => chain().toggleStrike().run(), editor.isActive('strike'), 'Strikethrough')}
        <select
          aria-label="Text colour"
          className={styles.select}
          value=""
          disabled={disabled}
          onChange={(event) => {
            if (event.target.value === 'none') chain().unsetColor().run();
            else if (event.target.value) chain().setColor(event.target.value).run();
          }}
        >
          <option value="">Colour</option>
          {PALETTE.map((colour) => (
            <option key={colour.value} value={colour.value}>
              {colour.name}
            </option>
          ))}
          <option value="none">Default colour</option>
        </select>
        <select
          aria-label="Highlight"
          className={styles.select}
          value=""
          disabled={disabled}
          onChange={(event) => {
            if (event.target.value === 'none') chain().unsetHighlight().run();
            else if (event.target.value) chain().setHighlight({ color: event.target.value }).run();
          }}
        >
          <option value="">Highlight</option>
          {HIGHLIGHTS.map((colour) => (
            <option key={colour.value} value={colour.value}>
              {colour.name}
            </option>
          ))}
          <option value="none">No highlight</option>
        </select>
        {btn('Left', () => chain().setTextAlign('left').run(), editor.isActive({ textAlign: 'left' }), 'Align left')}
        {btn('Centre', () => chain().setTextAlign('center').run(), editor.isActive({ textAlign: 'center' }), 'Align centre')}
        {btn('Right', () => chain().setTextAlign('right').run(), editor.isActive({ textAlign: 'right' }), 'Align right')}
        {btn('Bullets', () => chain().toggleBulletList().run(), editor.isActive('bulletList'), 'Bulleted list')}
        {btn('Numbers', () => chain().toggleOrderedList().run(), editor.isActive('orderedList'), 'Numbered list')}
        {btn('Quote', () => chain().toggleBlockquote().run(), editor.isActive('blockquote'), 'Quote')}
        {btn('Link', () => setLinkOpen((open) => !open), editor.isActive('link'), 'Link')}
        {btn('Line', () => chain().setHorizontalRule().run(), false, 'Horizontal line')}
        {btn('Clear', () => chain().unsetAllMarks().clearNodes().run(), false, 'Clear formatting')}
      </div>
      {linkOpen ? (
        <div className={styles.linkRow}>
          <input
            aria-label="Link address"
            value={href}
            onChange={(event) => setHref(event.target.value)}
            placeholder="https://"
          />
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(href)) chain().extendMarkRange('link').setLink({ href }).run();
              setLinkOpen(false);
            }}
          >
            Apply
          </button>
          <button
            type="button"
            className={styles.btn}
            onClick={() => {
              chain().extendMarkRange('link').unsetLink().run();
              setLinkOpen(false);
            }}
          >
            Remove link
          </button>
        </div>
      ) : null}
      <EditorContent editor={editor} className={styles.editor} />
    </div>
  );
}
