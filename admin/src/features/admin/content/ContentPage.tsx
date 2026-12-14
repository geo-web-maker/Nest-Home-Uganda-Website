import { ArchivePreview, ExportSectionPicker, type ArchivePreviewData } from './ContentSections';
import { RichTextEditor } from '../../../components/admin/RichTextEditor';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { BackButton } from '../../../components/admin/BackButton';
import { useDetailBack } from '../../../components/admin/useDetailBack';
import { ImageUploadField } from '../../../components/admin/ImageUploadField';
import { DataTable, type DataColumn } from '../../../components/admin/DataTable';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { Field, requiredProps } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import type { ContentField, ContentKind, ContentList, ContentRecord } from './types';
import styles from './ContentPage.module.css';
import { cx } from '@shared/lib/cx';

const tabs: ContentKind[] = [
  'services',
  'team',
  'faqs',
  'testimonials',
  'areas',
  'pricing',
  'articles',
  'pages',
];
const fields: Record<ContentKind, ContentField[]> = {
  services: [
    { key: 'slug', kind: 'text', required: true },
    { key: 'name', kind: 'localized', required: true },
    { key: 'summary', kind: 'localized' },
    { key: 'number', kind: 'number' },
    { key: 'hero_label', kind: 'localized' },
    { key: 'hero_headline', kind: 'localized' },
    { key: 'hero_lead', kind: 'localized' },
    { key: 'facts', kind: 'lines' },
    { key: 'who_for', kind: 'lines' },
    { key: 'includes', kind: 'lines' },
    { key: 'how_often', kind: 'localized' },
    { key: 'hero_image_url', kind: 'image-url' },
    { key: 'photo_media_id', kind: 'image-id' },
    { key: 'icon_key', kind: 'text' },
    { key: 'related', kind: 'lines' },
    { key: 'seo_title', kind: 'localized' },
    { key: 'seo_description', kind: 'localized' },
    { key: 'sort_order', kind: 'number' },
    { key: 'published', kind: 'boolean' },
  ],
  team: [
    { key: 'name', kind: 'text', required: true },
    { key: 'role', kind: 'localized', required: true },
    { key: 'qualification', kind: 'localized', required: true },
    { key: 'registration_number', kind: 'text' },
    { key: 'bio', kind: 'localized' },
    { key: 'photo_media_id', kind: 'image-id' },
    { key: 'sort_order', kind: 'number' },
    { key: 'published', kind: 'boolean' },
  ],
  faqs: [
    { key: 'question', kind: 'localized', required: true },
    { key: 'answer', kind: 'localized' },
    { key: 'service_id', kind: 'text' },
    { key: 'sort_order', kind: 'number' },
    { key: 'published', kind: 'boolean' },
  ],
  testimonials: [
    { key: 'first_name', kind: 'text', required: true },
    { key: 'area', kind: 'text', required: true },
    { key: 'quote', kind: 'localized', required: true },
    { key: 'permission_received', kind: 'boolean', required: true },
    { key: 'approved', kind: 'boolean' },
  ],
  areas: [
    { key: 'name', kind: 'text', required: true },
    { key: 'aliases', kind: 'lines' },
    { key: 'sort_order', kind: 'number' },
  ],
  pricing: [
    { key: 'key', kind: 'text', required: true },
    { key: 'tag', kind: 'localized' },
    { key: 'title', kind: 'localized', required: true },
    { key: 'text', kind: 'localized' },
    { key: 'price_text', kind: 'localized' },
    { key: 'show', kind: 'boolean' },
    { key: 'sort_order', kind: 'number' },
  ],
  articles: [
    { key: 'slug', kind: 'text', required: true },
    { key: 'title', kind: 'localized', required: true },
    { key: 'body', kind: 'rich' },
    { key: 'image_media_id', kind: 'image-id' },
    { key: 'published_at', kind: 'text' },
  ],
  pages: [
    { key: 'key', kind: 'text', required: true },
    { key: 'title', kind: 'localized', required: true },
    { key: 'body', kind: 'rich' },
    { key: 'published', kind: 'boolean' },
  ],
};
const statusKey: Partial<Record<ContentKind, string>> = {
  services: 'published',
  team: 'published',
  faqs: 'published',
  testimonials: 'approved',
  pricing: 'show',
  pages: 'published',
};
function recordList(data: ContentList | undefined): ContentRecord[] {
  if (Array.isArray(data)) return data;
  return data?.items ?? [];
}
function display(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value);
  if (Array.isArray(value)) return value.map(display).join('\n');
  if (typeof value === 'object' && 'en' in value)
    return String((value as Record<string, unknown>).en ?? '');
  return JSON.stringify(value);
}
function buildBody(
  kind: ContentKind,
  form: Record<string, string | boolean>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of fields[kind]) {
    const value = form[field.key];
    if (value === undefined) continue;
    if (value === '' && (field.kind === 'image-id' || field.kind === 'image-url')) { body[field.key] = null; continue; }
    if (value === '') continue;
    if (field.kind === 'localized' || field.kind === 'rich') body[field.key] = { en: String(value) };
    else if (field.kind === 'boolean') body[field.key] = Boolean(value);
    else if (field.kind === 'number') body[field.key] = Number(value);
    else if (field.kind === 'lines') {
      const lines = String(value)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      body[field.key] =
        kind === 'services' && ['facts', 'who_for', 'includes'].includes(field.key)
          ? lines.map((line) => ({ en: line }))
          : lines;
    } else body[field.key] = value;
  }
  return body;
}
export function ContentPage() {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const tab = tabs.includes(params.get('tab') as ContentKind)
    ? (params.get('tab') as ContentKind)
    : 'services';
  const [selected, setSelected] = useState<ContentRecord | null>(null);
  const [form, setForm] = useState<Record<string, string | boolean>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const canWrite = hasScopes(user, ['content:write']);
  const canRead = hasScopes(user, ['content:read']);
  const canPublish = hasScopes(user, ['content:publish']);
  const canUploadMedia = hasScopes(user, ['media:write']);
  const [transferFile, setTransferFile] = useState<File | null>(null);
  const [transferPreview, setTransferPreview] = useState<ArchivePreviewData | null>(null);
  const [transferResult, setTransferResult] = useState<string | null>(null);
  const closeEditor = () => { setSelected(null); setForm({}); setEditorOpen(false); };
  useDetailBack(editorOpen, closeEditor);
  const downloadArchive = async (path: string, filename: string) => {
    const blob = await apiClient.getBlob(path);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };
  const validateTransfer = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiClient.post<ArchivePreviewData>('/admin/content-transfer/validate', body);
    },
    onSuccess: (result) => { setTransferPreview(result); setTransferResult(null); },
  });
  const importTransfer = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiClient.post<{ counts: Record<string, number>; missing_assets: string[] }>('/admin/content-transfer/import', body);
    },
    onSuccess: (result) => {
      setTransferResult(`Imported ${Object.values(result.counts).reduce((sum, value) => sum + value, 0)} records.` +
        (result.missing_assets.length ? ` ${result.missing_assets.length} media asset(s) were missing from the archive.` : ''));
      setTransferPreview(null);
      setTransferFile(null);
      void client.invalidateQueries({ queryKey: ['admin', 'content'] });
    },
  });
  const itemsQuery = useQuery({
    queryKey: ['admin', 'content', tab],
    queryFn: () =>
      apiClient.get<ContentList>(`/admin/${tab}`, { params: { page: 1, page_size: 100 } }),
  });
  const items = useMemo(() => recordList(itemsQuery.data), [itemsQuery.data]);
  const save = useMutation({
    mutationFn: () =>
      selected
        ? apiClient.patch<ContentRecord>(
            `/admin/${tab}/${encodeURIComponent(selected.id)}`,
            buildBody(tab, form),
          )
        : apiClient.post<ContentRecord>(`/admin/${tab}`, buildBody(tab, form)),
    onSuccess: async () => {
      setSelected(null);
      setForm({});
      setEditorOpen(false);
      await client.invalidateQueries({ queryKey: ['admin', 'content', tab] });
    },
  });
  const columns: DataColumn<ContentRecord>[] = [
    {
      key: 'title',
      header: t('content.columns.title'),
      cell: (row) =>
        display(
          row.name ??
            row.title ??
            row.question ??
            row.first_name ??
            row.key ??
            row.slug ??
            row.alt_text,
        ) || t('content.untitled'),
    },
    {
      key: 'status',
      header: t('content.columns.status'),
      cell: (row) => {
        const key = statusKey[tab];
        if (!key) return t('content.notApplicable');
        const live = Boolean(row[key]);
        return (
          <Badge tone={live ? 'default' : 'new'}>
            {live ? t('content.published') : t('content.draft')}
          </Badge>
        );
      },
    },
    {
      key: 'order',
      header: t('content.columns.order'),
      cell: (row) => display(row.sort_order ?? row.number),
    },
    {
      key: 'actions',
      header: t('content.columns.actions'),
      cell: (row) => (
        <div className={styles.rowActions}>
          <Button
            variant="outline"
            disabled={!canWrite}
            onClick={() => {
              setSelected(row);
              setEditorOpen(true);
              const next: Record<string, string | boolean> = {};
              for (const field of fields[tab]) {
                const value = (row as Record<string, unknown>)[field.key];
                next[field.key] = field.kind === 'boolean' ? Boolean(value) : display(value);
              }
              setForm(next);
            }}
          >
            {t('content.edit')}
          </Button>
        </div>
      ),
    },
  ];
  return (
    <div className={cx(styles.page, editorOpen && styles.editorMode)}>
      <div className={styles.overview}>
      <PageHeader
        title={t('nav.content')}
        actions={
          canWrite ? (
            <Button
              onClick={() => {
                setSelected(null);
                setForm({});
                setEditorOpen(true);
              }}
            >
              {t('content.newItem')}
            </Button>
          ) : undefined
        }
      />
      <section className={styles.transfer} aria-labelledby="content-transfer-heading">
        <div>
          <h2 id="content-transfer-heading">Export / import all content</h2>
          <p className={styles.help}>Export services, hero media, pages including privacy content, careers, articles, settings and every other writable public-site record in one structured ZIP. Imports add or update records by ID and never delete records missing from the archive.</p>
        </div>
        <div className={styles.rowActions}>
          <Button variant="outline" disabled={!canRead} onClick={() => void downloadArchive('/admin/content-transfer/export', 'bloomwell-content-export.zip')}>Export all content</Button>
          <Button variant="outline" disabled={!canRead} onClick={() => void downloadArchive('/admin/content-transfer/sample', 'bloomwell-content-sample.zip')}>Download sample ZIP</Button>
          {canWrite && <label className={styles.fileButton}>Choose ZIP<input type="file" accept=".zip,application/zip" hidden onChange={(event) => { const file = event.target.files?.[0] ?? null; setTransferFile(file); setTransferPreview(null); setTransferResult(null); if (file) validateTransfer.mutate(file); }} /></label>}
        </div>
        <ExportSectionPicker
          disabled={!canRead}
          onExport={(ids) => void downloadArchive(`/admin/content-transfer/export?sections=${encodeURIComponent(ids.join(','))}`, 'bloomwell-content-selection.zip')}
        />
        {transferFile && <p className={styles.note}>Selected: <strong>{transferFile.name}</strong>{validateTransfer.isPending ? ' — validating…' : ''}</p>}
        {transferPreview && <div className={styles.preview} role="status"><strong>Validated archive (format v{transferPreview.manifest?.version ?? 1})</strong><ArchivePreview data={transferPreview} /><Button disabled={importTransfer.isPending} onClick={() => { if (window.confirm('Import this validated archive? Existing records with matching IDs will be overwritten.')) importTransfer.mutate(transferFile!); }}>Apply import</Button></div>}
        {transferResult && <p className={styles.success} role="status">{transferResult}</p>}
        {(validateTransfer.isError || importTransfer.isError) && <p className={styles.error} role="alert">The archive could not be processed. Check that it is a Bloomwell sample/export ZIP and try again.</p>}
      </section>
      <FilterTabs
        label={t('content.tabsLabel')}
        value={tab}
        tabs={tabs.map((kind) => ({ value: kind, label: t(`content.tabs.${kind}`) }))}
        onChange={(value) => {
          setParams({ tab: value });
          setSelected(null);
          setForm({});
          setEditorOpen(false);
        }}
      />
      {tab === 'pages' ? <p className={styles.help}>{t('content.pagesHelp')}</p> : null}
      {itemsQuery.isError ? (
        <div role="alert">
          <p>{t('content.error')}</p>
          <Button variant="outline" onClick={() => void itemsQuery.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={items}
          getRowKey={(row) => row.id}
          loading={itemsQuery.isFetching}
          labels={{
            caption: t('content.table.caption'),
            loading: t('content.table.loading'),
            empty: t('content.table.empty'),
          }}
        />
      )}
      </div>
      {editorOpen ? (
        <section className={styles.editor}>
          <div style={{ marginBottom: '0.5rem' }}><BackButton onClick={closeEditor} label={t('common.back')} /></div>
          <div className={styles.editorHeading}>
            <h2>{selected ? t('content.editItem') : t('content.newItem')}</h2>
          </div>
          <form
            className={styles.fields}
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            {fields[tab].map((field) =>
              field.kind === 'image-id' || field.kind === 'image-url' ? (
                <ImageUploadField
                  key={field.key}
                  label={t(field.key === 'photo_media_id' && tab === 'team' ? 'content.fields.team_photo' : `content.fields.${field.key}`)}
                  value={String(form[field.key] ?? '')}
                  valueKind={field.kind === 'image-id' ? 'id' : 'url'}
                  disabled={!canWrite}
                  canUpload={canUploadMedia}
                  onChange={(value) => setForm((current) => ({ ...current, [field.key]: value }))}
                />
              ) : field.kind === 'boolean' ? (
                <Checkbox
                  key={field.key}
                  label={t(`content.fields.${field.key}`)}
                  checked={Boolean(form[field.key])}
                  disabled={
                    !canWrite ||
                    (field.key === statusKey[tab] &&
                      !canPublish &&
                      tab !== 'testimonials' &&
                      tab !== 'pricing')
                  }
                  onChange={(event) =>
                    setForm((current) => ({ ...current, [field.key]: event.target.checked }))
                  }
                />
              ) : field.kind === 'rich' ? (
                <RichTextEditor
                  key={`${selected?.id ?? 'new'}-${field.key}`}
                  label={t(`content.fields.${field.key}`)}
                  value={String(form[field.key] ?? '')}
                  disabled={!canWrite}
                  onChange={(html) => setForm((current) => ({ ...current, [field.key]: html }))}
                />
              ) : (
                <Field
                  key={field.key}
                  {...(field.kind === 'textarea' ||
                  field.kind === 'lines' ||
                  field.kind === 'localized'
                    ? { kind: 'textarea' as const, rows: 3 }
                    : { type: field.kind === 'number' ? ('number' as const) : ('text' as const) })}
                  label={t(`content.fields.${field.key}`)}
                  {...requiredProps(field.required, t('common.required'))}
                  value={form[field.key] === undefined ? '' : String(form[field.key])}
                  onChange={(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                    setForm((current) => ({ ...current, [field.key]: event.target.value }))
                  }
                  disabled={
                    !canWrite || (tab === 'articles' && field.key === 'published_at' && !canPublish)
                  }
                />
              ),
            )}
            {save.isError && <p role="alert">{t('content.saveError')}</p>}
            <div className={styles.rowActions}>
              <Button type="submit" disabled={!canWrite || save.isPending}>
                {save.isPending ? t('content.saving') : t('content.saveDraft')}
              </Button>
              {canWrite && canPublish && statusKey[tab] && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const key = statusKey[tab] as string;
                    setForm((current) => ({ ...current, [key]: true }));
                    save.mutate();
                  }}
                >
                  {t('content.publish')}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  closeEditor();
                }}
              >
                {t('common.cancel')}
              </Button>
              {selected && (
                <a
                  href={
                    tab === 'services'
                      ? `/services/${encodeURIComponent(String(selected.slug ?? ''))}`
                      : tab === 'articles'
                        ? `/faq/${encodeURIComponent(String(selected.slug ?? ''))}`
                        : `/${tab}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('content.preview')}
                </a>
              )}
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
