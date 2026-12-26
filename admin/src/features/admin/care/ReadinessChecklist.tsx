import { Notice } from '@shared/components/dialogs/Notice';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge } from '@shared/components/ui/Badge';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { Field } from '@shared/components/ui/Field';
import { apiClient } from '@shared/lib/api/client';
import { LoadingNote } from '../../../components/admin/LoadingNote';
import { GROUP_LABELS, READINESS_GUIDE, suggestVersion, type ReadinessGuide } from './readinessGuide';
import styles from './ReadinessChecklist.module.css';
import { friendlyError } from '../../../admin-native/connection';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';

export type ReadinessItem = { id: string; label: string; status: string; detail?: string; blocking?: boolean };
export type SettingRow = { id: string; type: string; value: unknown; default?: unknown };
export type ReadinessPayload = { ready: boolean; items: ReadinessItem[] };

export const READINESS_KEY = ['admin', 'care', 'readiness'] as const;
export const SETTINGS_KEY = ['admin', 'care', 'settings'] as const;

/** Loads the checks and the settings behind them, and saves one setting at a time. */
export function useReadiness() {
  const client = useQueryClient();
  const readiness = useQuery({ queryKey: READINESS_KEY, queryFn: () => apiClient.get<ReadinessPayload>('/admin/care/readiness'), retry: false });
  const settings = useQuery({ queryKey: SETTINGS_KEY, queryFn: () => apiClient.get<{ items: SettingRow[] }>('/admin/care/settings'), retry: false });
  async function save(id: string, value: unknown) {
    await apiClient.put(`/admin/care/settings/${encodeURIComponent(id)}`, { value });
    await Promise.all([client.invalidateQueries({ queryKey: READINESS_KEY }), client.invalidateQueries({ queryKey: SETTINGS_KEY })]);
  }
  return {
    items: readiness.data?.items ?? [],
    settings: settings.data?.items ?? [],
    pending: readiness.isPending || settings.isPending,
    failed: readiness.isError,
    refetch: () => { void readiness.refetch(); void settings.refetch(); },
    fetching: readiness.isFetching || settings.isFetching,
    save,
  };
}

const isDone = (item: ReadinessItem) => item.status === 'set' || item.status === 'default';

interface ChecklistProps {
  items: ReadinessItem[];
  settings: SettingRow[];
  canWrite: boolean;
  onSave: (id: string, value: unknown) => Promise<void>;
  /** Heading for the progress line, for example "go-live checks". */
  noun?: string;
  /** Show the items grouped under their group name. Off on pages that show one topic. */
  grouped?: boolean;
}

/** One list for every go-live check: what is missing, why it matters, and the control to finish it. */
export function ReadinessChecklist({ items, settings, canWrite, onSave, noun = 'checks', grouped = false }: ChecklistProps) {
  const done = items.filter(isDone).length;
  const todo = items.filter((item) => !isDone(item));
  const finished = items.filter(isDone);
  const percent = items.length ? Math.round((done / items.length) * 100) : 0;
  const byId = new Map(settings.map((row) => [row.id, row]));

  const renderItem = (item: ReadinessItem) => (
    <ReadinessCard key={item.id} item={item} setting={byId.get(item.id)} canWrite={canWrite} onSave={onSave} />
  );
  const groupOf = (item: ReadinessItem) => GROUP_LABELS[READINESS_GUIDE[item.id]?.group ?? 'care'];
  const section = (list: ReadinessItem[]) => {
    if (!grouped) return <ul className={styles.list}>{list.map(renderItem)}</ul>;
    const groups = [...new Set(list.map(groupOf))];
    return groups.map((name) => (
      <div key={name} className={styles.group}>
        <h3 className={styles.groupTitle}>{name}</h3>
        <ul className={styles.list}>{list.filter((item) => groupOf(item) === name).map(renderItem)}</ul>
      </div>
    ));
  };

  return (
    <div className={styles.root} data-guide="admin.list">
      <div className={styles.summary} role="status">
        <p className={styles.summaryText}>
          {todo.length === 0 ? `All ${noun} are done.` : `${done} of ${items.length} ${noun} done. ${todo.length} to finish.`}
        </p>
        <div className={styles.bar} role="progressbar" aria-label={`Progress through ${noun}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span className={styles.barFill} style={{ width: `${percent}%` }} />
        </div>
      </div>
      {!canWrite && todo.length > 0 && (
        <p className={styles.note}>You can see what is missing. Ask someone with care settings access to finish these.</p>
      )}
      {todo.length > 0 && <div className={styles.todo}><h2 className={styles.heading}>To finish</h2>{section(todo)}</div>}
      {finished.length > 0 && (
        <details className={styles.doneBlock} open={todo.length === 0}>
          <summary className={styles.doneSummary}>Done ({finished.length})</summary>
          {section(finished)}
        </details>
      )}
    </div>
  );
}

function ReadinessCard({ item, setting, canWrite, onSave }: { item: ReadinessItem; setting?: SettingRow; canWrite: boolean; onSave: ChecklistProps['onSave'] }) {
  const guide = READINESS_GUIDE[item.id];
  const done = isDone(item);
  const title = guide?.title ?? item.label;
  return (
    <li className={styles.card} data-status={done ? 'done' : 'todo'} data-check={item.id} data-guide={item.id === 'retention.photos_months' ? 'admin.record' : undefined}>
      <div className={styles.cardHead}>
        <h4 className={styles.cardTitle}>{title}</h4>
        <Badge tone={done ? 'default' : 'new'}>{done ? (item.status === 'default' ? 'Standard value' : 'Done') : 'To do'}</Badge>
      </div>
      {guide?.why && <p className={styles.why}>{guide.why}</p>}
      {!done && guide?.how && (
        <ol className={styles.how}>{guide.how.map((step) => <li key={step}>{step}</li>)}</ol>
      )}
      {item.detail && <p className={styles.detail}>{item.detail}</p>}
      <Fixer item={item} guide={guide} setting={setting} canWrite={canWrite} done={done} onSave={onSave} title={title} />
    </li>
  );
}

function Fixer({ item, guide, setting, canWrite, done, onSave, title }: { item: ReadinessItem; guide?: ReadinessGuide; setting?: SettingRow; canWrite: boolean; done: boolean; onSave: ChecklistProps['onSave']; title: string }) {
  const kind = guide?.kind ?? (setting?.type === 'boolean' ? 'toggle' : setting?.type === 'integer' ? 'number' : setting ? 'text' : 'info');
  const initial = setting?.value;
  const [draft, setDraft] = useState<string>(() => (Array.isArray(initial) ? initial.join('\n') : initial === undefined || initial === null || initial === false || (kind === 'number' && Number(initial) === 0) ? '' : String(initial)));
  const [checked, setChecked] = useState(Boolean(initial));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  if (kind === 'link' && guide?.to) {
    return done ? null : <Button variant="outline" href={guide.to}>{guide.toLabel ?? 'Open'}</Button>;
  }
  if (kind === 'info') return null;
  if (!setting) return null;
  if (!canWrite) return null;

  async function submit() {
    setMessage(null);
    let value: unknown = draft.trim();
    if (kind === 'toggle') value = checked;
    if (kind === 'number') {
      const n = Number(draft);
      if (!Number.isInteger(n) || n < (guide?.min ?? 0) || n > (guide?.max ?? 1_000_000)) {
        setMessage({ tone: 'error', text: `Enter a whole number from ${guide?.min ?? 0} to ${guide?.max ?? 1_000_000}.` });
        return;
      }
      value = n;
    }
    if (kind === 'list') value = draft.split('\n').map((line) => line.trim()).filter(Boolean);
    if ((kind === 'line' || kind === 'text') && !String(value)) { setMessage({ tone: 'error', text: 'This cannot be empty.' }); return; }
    setSaving(true);
    try { await onSave(item.id, value); setMessage({ tone: 'ok', text: 'Saved.' }); }
    catch (error) { setMessage({ tone: 'error', text: friendlyError(error, 'Could not save. Try again.') }); }
    finally { setSaving(false); }
  }

  return (
    <form className={styles.fixer} onSubmit={(event) => { event.preventDefault(); void submit(); }} aria-label={`Set: ${title}`}>
      {kind === 'toggle' && <Checkbox label={guide?.confirm ?? title} checked={checked} onChange={(e) => setChecked(e.target.checked)} />}
      {kind === 'number' && (
        <Field label={`${title} value${guide?.unit ? ` (${guide.unit})` : ''}`} type="number" inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      {kind === 'line' && (
        <div className={styles.lineRow}>
          <Field label={`${title} value`} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {guide?.suggestsVersion && <Button type="button" variant="outline" onClick={() => setDraft(suggestVersion())}>Use today&apos;s date</Button>}
        </div>
      )}
      {(kind === 'text' || kind === 'list') && (
        <Field kind="textarea" label={title} rows={kind === 'list' ? 3 : 6} value={draft} onChange={(e) => setDraft(e.target.value)} />
      )}
      <div className={styles.fixerActions}>
        <Button type="submit" data-guide={item.id === 'retention.photos_months' ? 'admin.action' : undefined} loading={saving}>{done ? 'Save change' : 'Save'}</Button>
        {message && <p role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? styles.error : styles.ok}>{message.text}</p>}
      </div>
    </form>
  );
}

/** The routed pages call useReadiness() for the header Refresh, then pass the result here. */
export function ReadinessSection({ data, include, noun, grouped, canWrite }: { data: ReturnType<typeof useReadiness>; include?: (id: string) => boolean; noun?: string; grouped?: boolean; canWrite: boolean }) {
  if (data.pending) return <LoadingNote>Loading checks…</LoadingNote>;
  if (data.failed) {
    return (
      <Notice tone="error">
        <p>The checks could not be loaded. Check your connection, then try again.</p>
        <ButtonGroup flush><Button variant="outline" onClick={data.refetch}>Try again</Button></ButtonGroup>
      </Notice>
    );
  }
  const items = include ? data.items.filter((item) => include(item.id)) : data.items;
  return <ReadinessChecklist items={items} settings={data.settings} canWrite={canWrite} onSave={data.save} noun={noun} grouped={grouped} />;
}

