import { Notice } from '@shared/components/dialogs/Notice';
import { ContentTransferPanel } from './ContentTransferPanel';
import { fieldProblems } from '../../../admin-native/connection';
import { InlineTextEditor } from '../../../components/admin/InlineTextEditor';
import { RichTextEditor } from '../../../components/admin/RichTextEditor';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, type ChangeEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { DetailStage } from '../../../components/admin/DetailStage';
import { useDetailBack } from '../../../components/admin/useDetailBack';
import { ImageUploadField } from '../../../components/admin/ImageUploadField';
import { DataTable, type DataColumn } from '../../../components/admin/DataTable';
import { MoreActions, type MoreAction } from '../../../components/admin/MoreActions';
import { PageHeader } from '../../../components/admin/PageHeader';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { Modal } from '@shared/components/dialogs/Modal';
import { Field, requiredProps } from '@shared/components/ui/Field';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import { useAuth } from '../auth/useAuth';
import { hasScopes } from '../auth/hasScopes';
import type { ContentField, ContentKind, ContentList, ContentRecord } from './types';
import styles from './ContentPage.module.css';
import { cx } from '@shared/lib/cx';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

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
const SORTABLE: ContentKind[] = ['services', 'team', 'faqs', 'areas', 'pricing'];
const PUBLIC_SITE = String(import.meta.env.VITE_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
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
    if (field.kind === 'localized' || field.kind === 'rich' || field.kind === 'rich-inline') body[field.key] = { en: String(value) };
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
  const closeEditor = () => { setSelected(null); setForm({}); setEditorOpen(false); };
  useDetailBack(editorOpen, closeEditor);
  const itemsQuery = useQuery({
    queryKey: ['admin', 'content', tab],
    queryFn: () =>
      apiClient.get<ContentList>(`/admin/${tab}`, { params: { page: 1, page_size: 100 } }),
  });
  const sortable = SORTABLE.includes(tab);
  const items = useMemo(() => {
    const list = recordList(itemsQuery.data);
    if (!sortable) return list;
    const order = (row: ContentRecord) => Number(row.sort_order ?? row.number ?? 0) || 0;
    return [...list].sort((a, b) => order(a) - order(b));
  }, [itemsQuery.data, sortable]);
  const [rowNotice, setRowNotice] = useState('');
  const [rowError, setRowError] = useState('');
  const refresh = () => client.invalidateQueries({ queryKey: ['admin', 'content', tab] });
  const openEditorFor = (row: ContentRecord) => {
    setSelected(row);
    setEditorOpen(true);
    const next: Record<string, string | boolean> = {};
    for (const field of fields[tab]) {
      const value = (row as Record<string, unknown>)[field.key];
      next[field.key] = field.kind === 'boolean' ? Boolean(value) : display(value);
    }
    setForm(next);
  };
  const previewHref = (row: ContentRecord): string | null => {
    const slug = encodeURIComponent(String(row.slug ?? ''));
    const path =
      tab === 'services' ? (row.slug ? `/services/${slug}` : '/services')
      : tab === 'articles' ? (row.slug ? `/faq/${slug}` : '/faq')
      : tab === 'pages' ? null
      : `/${tab === 'faqs' ? 'faq' : tab === 'team' ? 'about' : tab === 'areas' ? 'contact' : tab === 'pricing' ? 'services' : tab}`;
    return path ? `${PUBLIC_SITE}${path}` : null;
  };
  const togglePublish = useMutation({
    mutationFn: ({ row, live }: { row: ContentRecord; live: boolean }) =>
      apiClient.patch<ContentRecord>(`/admin/${tab}/${encodeURIComponent(row.id)}`, { [statusKey[tab] as string]: live }),
    onMutate: () => { setRowError(''); setRowNotice(''); },
    onSuccess: async (_data, { live }) => { setRowNotice(t(live ? 'content.nowPublished' : 'content.nowDraft')); await refresh(); },
    onError: () => setRowError(t('content.actionError')),
  });
  const reorder = useMutation({
    mutationFn: async ({ row, dir }: { row: ContentRecord; dir: -1 | 1 }) => {
      const at = items.findIndex((r) => r.id === row.id);
      const to = at + dir;
      if (at < 0 || to < 0 || to >= items.length) return;
      const next = [...items];
      [next[at], next[to]] = [next[to] as ContentRecord, next[at] as ContentRecord];
      // Give every row its position (1, 2, 3...) so equal or missing numbers can never block a move.
      const changed = next.flatMap((r, i) => (Number(r.sort_order ?? NaN) === i + 1 ? [] : [{ r, n: i + 1 }]));
      await Promise.all(changed.map(({ r, n }) => apiClient.patch(`/admin/${tab}/${encodeURIComponent(r.id)}`, { sort_order: n })));
    },
    onMutate: () => { setRowError(''); setRowNotice(''); },
    onSuccess: async () => { setRowNotice(t('content.orderSaved')); await refresh(); },
    onError: async () => { setRowError(t('content.actionError')); await refresh(); },
  });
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
  const [pendingDelete, setPendingDelete] = useState<ContentRecord | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => apiClient.delete<void>(`/admin/${tab}/${encodeURIComponent(id)}`),
    onSuccess: async () => {
      setPendingDelete(null);
      closeEditor();
      await client.invalidateQueries({ queryKey: ['admin', 'content', tab] });
    },
  });
  const itemName = (row: ContentRecord) =>
    display(row.name ?? row.title ?? row.question ?? row.first_name ?? row.key ?? row.slug ?? row.alt_text) ||
    t('content.untitled');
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
      cell: (row) => {
        const key = statusKey[tab];
        const live = key ? Boolean(row[key]) : false;
        const mayToggle = canWrite && Boolean(key) && (canPublish || tab === 'testimonials' || tab === 'pricing');
        const at = items.findIndex((r) => r.id === row.id);
        const busyRow = reorder.isPending || togglePublish.isPending;
        const more: MoreAction[] = [];
        if (sortable) {
          more.push(
            { label: t('content.moveUp'), disabled: !canWrite || at <= 0 || busyRow, onSelect: () => reorder.mutate({ row, dir: -1 }) },
            { label: t('content.moveDown'), disabled: !canWrite || at < 0 || at >= items.length - 1 || busyRow, onSelect: () => reorder.mutate({ row, dir: 1 }) },
          );
        }
        const href = previewHref(row);
        if (href) more.push({ label: t('content.preview'), onSelect: () => { window.open(href, '_blank', 'noopener,noreferrer'); } });
        more.push({
          label: t('content.delete'),
          danger: true,
          disabled: !canWrite,
          onSelect: () => { remove.reset(); setPendingDelete(row); },
        });
        return (
          <div className={styles.rowActions}>
            <Button variant="outline" data-guide={row.id === 'DEMO-RECORD-001' ? 'admin.action' : undefined} disabled={!canWrite} onClick={() => openEditorFor(row)}>
              {t('content.edit')}
            </Button>
            {key && (
              <Button
                variant="outline"
                disabled={!mayToggle || busyRow}
                onClick={() => togglePublish.mutate({ row, live: !live })}
              >
                {live ? t('content.unpublish') : t('content.publish')}
              </Button>
            )}
            <MoreActions actions={more} label={t('content.more')} />
          </div>
        );
      },
    },
  ];
  return (
    <div className={cx(styles.page, editorOpen && styles.detailMode)}>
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
      <ContentTransferPanel canRead={canRead} canWrite={canWrite} />
      <FilterTabs
        label={t('content.tabsLabel')}
        value={tab}
        tabs={tabs.map((kind) => ({ value: kind, label: t(`content.tabs.${kind}`) }))}
        onChange={(value) => {
          setParams({ tab: value });
          setRowError('');
          setRowNotice('');
          setSelected(null);
          setForm({});
          setEditorOpen(false);
        }}
      />
      {tab === 'pages' ? <p className={styles.help}>{t('content.pagesHelp')}</p> : null}
      {rowError && <Notice tone="error">{rowError}</Notice>}
      {rowNotice && !rowError && <Notice tone="info">{rowNotice}</Notice>}
      {itemsQuery.isError ? (
        <Notice tone="error">
          <p>{t('content.error')}</p>
          <ButtonGroup><Button variant="outline" onClick={() => void itemsQuery.refetch()}>
            {t('common.retry')}
          </Button></ButtonGroup>
        </Notice>
      ) : (
        <DataTable
          columns={columns}
          rows={items}
          getRowKey={(row) => row.id}
          guideList
          guideRecordKey="DEMO-RECORD-001"
          loading={itemsQuery.isFetching}
          labels={{
            caption: t('content.table.caption'),
            loading: t('content.table.loading'),
            empty: t('content.table.empty'),
          }}
        />
      )}
      </div>
      {pendingDelete ? (
        <Modal id="content-delete-title" role="alertdialog" hideClose
          title={t('content.deleteTitle', { name: itemName(pendingDelete) })}
          onClose={() => setPendingDelete(null)}>
          <p>{t('content.deleteBody')}</p>
          {remove.isError && <Notice tone="error">{t('content.deleteError')}</Notice>}
          <div className={styles.rowActions}>
            <Button variant="outline" onClick={() => setPendingDelete(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(pendingDelete.id)}>
              {t('content.delete')}
            </Button>
          </div>
        </Modal>
      ) : null}
      {editorOpen ? (
        <DetailStage onBack={closeEditor} backLabel={t('common.back')} width="wide">
        <section className={styles.editor}>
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
              ) : field.kind === 'rich-inline' ? (
                <InlineTextEditor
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
            {save.isError && <Notice tone="error">{fieldProblems(save.error) ?? t('content.saveError')}</Notice>}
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
              {selected && previewHref(selected) && (
                <a href={previewHref(selected) ?? undefined} target="_blank" rel="noopener noreferrer">
                  {t('content.preview')}
                </a>
              )}
            </div>
          </form>
        </section>
        </DetailStage>
      ) : null}
    </div>
  );
}
