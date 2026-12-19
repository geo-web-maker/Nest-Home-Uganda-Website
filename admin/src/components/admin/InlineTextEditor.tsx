import { EditorContent, useEditor } from '@tiptap/react';
import { useState } from 'react';
import { Group, Tool, inlineExtensions, isSafeHref, toEditorHtml } from './editorKit';
import styles from './RichTextEditor.module.css';

type Props = {
  label: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  /** Allow Enter to start a new line. Off by default: titles and short statements stay on one line. */
  multiline?: boolean;
};

/** One bare paragraph is stored without its <p> wrapper so short text stays short. */
export function toInlineValue(html: string): string {
  const match = /^<p>((?:(?!<\/?p>)[\s\S])*)<\/p>$/.exec(html);
  return match ? (match[1] as string) : html;
}

/**
 * Short-text editor: looks like an ordinary input. The formatting row (bold, italic, underline, link)
 * stays hidden until the person opens it with the "Aa" button.
 */
export function InlineTextEditor({ label, value, onChange, disabled = false, multiline = false }: Props) {
  const [formatOpen, setFormatOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('https://');
  const editor = useEditor({
    editable: !disabled,
    immediatelyRender: false,
    content: toEditorHtml(value),
    extensions: inlineExtensions(multiline),
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : toInlineValue(current.getHTML())),
    editorProps: {
      attributes: { 'aria-label': label, role: 'textbox', 'aria-multiline': String(multiline) },
      handleKeyDown: (_view, event) => !multiline && event.key === 'Enter',
    },
  });
  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const applyLink = () => {
    if (isSafeHref(href)) chain().extendMarkRange('link').setLink({ href }).run();
    setLinkOpen(false);
  };
  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <span className={styles.label}>{label}</span>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={formatOpen}
          aria-label={formatOpen ? 'Hide formatting' : 'Show formatting'}
          title={formatOpen ? 'Hide formatting' : 'Show formatting'}
          disabled={disabled}
          onClick={() => { setFormatOpen((open) => !open); setLinkOpen(false); }}
        >
          Aa
        </button>
      </div>
      <div className={styles.box}>
        {formatOpen ? (
          <div className={styles.inlineBar} role="toolbar" aria-label={`${label} formatting`}>
            <Group label="Text">
              <Tool icon="bold" label="Bold" run={() => chain().toggleBold().run()} active={editor.isActive('bold')} />
              <Tool icon="italic" label="Italic" run={() => chain().toggleItalic().run()} active={editor.isActive('italic')} />
              <Tool icon="underline" label="Underline" run={() => chain().toggleUnderline().run()} active={editor.isActive('underline')} />
              <Tool
                icon="link"
                label="Link"
                run={() => {
                  setHref((editor.getAttributes('link').href as string | undefined) ?? 'https://');
                  setLinkOpen((open) => !open);
                }}
                active={editor.isActive('link')}
              />
              <Tool icon="clear" label="Clear formatting" run={() => chain().unsetAllMarks().run()} />
            </Group>
          </div>
        ) : null}
        {formatOpen && linkOpen ? (
          <div className={styles.linkRow}>
            <input
              aria-label="Link address"
              value={href}
              autoFocus
              onChange={(event) => setHref(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') { event.preventDefault(); applyLink(); }
                if (event.key === 'Escape') setLinkOpen(false);
              }}
              placeholder="https://"
            />
            <button type="button" className={`${styles.textBtn} ${styles.textBtnPrimary}`} onClick={applyLink}>Apply</button>
            <button
              type="button"
              className={styles.textBtn}
              onClick={() => { chain().extendMarkRange('link').unsetLink().run(); setLinkOpen(false); }}
            >
              Remove link
            </button>
          </div>
        ) : null}
        <EditorContent editor={editor} className={styles.inline} />
      </div>
    </div>
  );
}
