import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { useState } from 'react';
import { Divider, Group, HIGHLIGHTS, PALETTE, SwatchMenu, Tool, fullExtensions, isSafeHref, toEditorHtml } from './editorKit';
import styles from './RichTextEditor.module.css';

export { toEditorHtml };

type Props = {
  label: string;
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
};

function headingValue(editor: Editor): string {
  for (const level of [2, 3, 4]) if (editor.isActive('heading', { level })) return String(level);
  return '0';
}

/** Full text editor for page and article text: headings, styles, colour, alignment, lists, quotes and links. */
export function RichTextEditor({ label, value, onChange, disabled = false }: Props) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('https://');
  const editor = useEditor({
    editable: !disabled,
    immediatelyRender: false,
    content: toEditorHtml(value),
    extensions: fullExtensions,
    onUpdate: ({ editor: current }) => onChange(current.isEmpty ? '' : current.getHTML()),
    editorProps: { attributes: { 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' } },
  });
  if (!editor) return null;
  const chain = () => editor.chain().focus();
  const tool = (icon: Parameters<typeof Tool>[0]['icon'], name: string, run: () => void, active = false) => (
    <Tool icon={icon} label={name} run={run} active={active} disabled={disabled} />
  );
  const openLink = () => {
    setHref((editor.getAttributes('link').href as string | undefined) ?? 'https://');
    setLinkOpen((open) => !open);
  };
  const applyLink = () => {
    if (isSafeHref(href)) chain().extendMarkRange('link').setLink({ href }).run();
    setLinkOpen(false);
  };
  return (
    <div className={styles.wrap}>
      <span className={styles.label}>{label}</span>
      <div className={styles.box}>
        <div className={styles.toolbar} role="toolbar" aria-label={`${label} formatting`}>
          <Group label="History">
            {tool('undo', 'Undo', () => chain().undo().run())}
            {tool('redo', 'Redo', () => chain().redo().run())}
          </Group>
          <Divider />
          <select
            aria-label="Text style"
            className={styles.select}
            value={headingValue(editor)}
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
          <Divider />
          <Group label="Text">
            {tool('bold', 'Bold', () => chain().toggleBold().run(), editor.isActive('bold'))}
            {tool('italic', 'Italic', () => chain().toggleItalic().run(), editor.isActive('italic'))}
            {tool('underline', 'Underline', () => chain().toggleUnderline().run(), editor.isActive('underline'))}
            {tool('strike', 'Strikethrough', () => chain().toggleStrike().run(), editor.isActive('strike'))}
            <SwatchMenu
              icon="colour"
              label="Text colour"
              options={PALETTE}
              current={editor.getAttributes('textStyle').color as string | undefined}
              resetLabel="Default colour"
              disabled={disabled}
              onPick={(colour) => (colour ? chain().setColor(colour).run() : chain().unsetColor().run())}
            />
            <SwatchMenu
              icon="highlight"
              label="Highlight"
              options={HIGHLIGHTS}
              current={editor.getAttributes('highlight').color as string | undefined}
              resetLabel="No highlight"
              disabled={disabled}
              onPick={(colour) => (colour ? chain().setHighlight({ color: colour }).run() : chain().unsetHighlight().run())}
            />
          </Group>
          <Divider />
          <Group label="Alignment">
            {tool('left', 'Align left', () => chain().setTextAlign('left').run(), editor.isActive({ textAlign: 'left' }))}
            {tool('center', 'Align centre', () => chain().setTextAlign('center').run(), editor.isActive({ textAlign: 'center' }))}
            {tool('right', 'Align right', () => chain().setTextAlign('right').run(), editor.isActive({ textAlign: 'right' }))}
          </Group>
          <Divider />
          <Group label="Blocks">
            {tool('bullets', 'Bulleted list', () => chain().toggleBulletList().run(), editor.isActive('bulletList'))}
            {tool('numbers', 'Numbered list', () => chain().toggleOrderedList().run(), editor.isActive('orderedList'))}
            {tool('quote', 'Quote', () => chain().toggleBlockquote().run(), editor.isActive('blockquote'))}
            {tool('link', 'Link', openLink, editor.isActive('link'))}
            {tool('line', 'Horizontal line', () => chain().setHorizontalRule().run())}
          </Group>
          <Divider />
          {tool('clear', 'Clear formatting', () => chain().unsetAllMarks().clearNodes().run())}
        </div>
        {linkOpen ? (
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
        <EditorContent editor={editor} className={styles.editor} />
      </div>
    </div>
  );
}
