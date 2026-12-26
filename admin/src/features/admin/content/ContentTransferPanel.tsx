import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Modal } from '@shared/components/dialogs/Modal';
import { ApiError, apiClient } from '@shared/lib/api/client';
import { dialogs } from '@shared/lib/dialogs';
import { ExportSectionPicker, type ArchivePreviewData } from './ContentSections';
import { friendlyError } from '../../../admin-native/connection';
import styles from './ContentPage.module.css';

type Action = 'new' | 'replace' | 'unchanged';
type PlanChange = { field: string; from: string; to: string };
type PlanRow = { action: Action; label: string; id: string; changes: PlanChange[]; no_id: boolean };
type PlanSection = { section: string; new: number; replace: number; unchanged: number; no_id: number; total: number; rows: PlanRow[]; truncated: boolean };
type PlanSettings = { group: string; total: number; changed: number; changes: PlanChange[] };
export type TransferPlan = {
  sections: PlanSection[];
  settings: PlanSettings[];
  totals: { new: number; replace: number; unchanged: number; no_id: number };
  deletes: number;
};
type Validated = ArchivePreviewData & { plan?: TransferPlan; missing_assets?: string[]; archive_bytes?: number; storage_error?: string | null };
type ImportResult = { counts: Record<string, number>; created?: Record<string, number>; missing_assets: string[] };
type ImportStep = { id: string; label: string; total: number; completed: number; status: 'pending' | 'running' | 'complete'; detail?: string };
type ImportProgressState = { filename: string; phase: 'uploading' | 'validating' | 'processing'; sections: ImportStep[] };
type TransferFailure = {
  title: string;
  message: string;
  reason?: string;
  section?: string;
  completed?: number;
  total?: number;
  completedSections?: string[];
  fields?: Record<string, string>;
  requestId?: string;
  retrySafe?: boolean;
};
type ImportEvent =
  | { type: 'started'; phase: 'validating'; sections: [] }
  | { type: 'plan'; sections: { id: string; label: string; total: number; detail?: string }[] }
  | { type: 'heartbeat' }
  | { type: 'section_started' | 'section_progress' | 'section_completed'; section: string; label: string; total: number; completed: number }
  | { type: 'complete'; result: ImportResult }
  | { type: 'failed'; section: string; label: string; completed: number; total: number; completed_sections: string[]; message: string; reason: string; fields?: Record<string, string>; request_id?: string; retry_safe?: boolean };

class ImportStreamFailure extends Error {
  constructor(readonly failure: TransferFailure) {
    super(failure.message);
    this.name = 'ImportStreamFailure';
  }
}

function describeTransferError(error: unknown, title = 'Transfer failed'): TransferFailure {
  if (error instanceof ImportStreamFailure) return error.failure;
  if (error instanceof ApiError) {
    return {
      title,
      message: error.message,
      reason: error.status === 0 ? 'Check the connection and retry. The same ZIP can be imported again safely.' : undefined,
      fields: error.fields,
      requestId: error.requestId,
      retrySafe: error.status === 0,
    };
  }
  return {
    title,
    message: friendlyError(error, 'The operation could not be completed.'),
  };
}

function failureFromEvent(event: Extract<ImportEvent, { type: 'failed' }>): TransferFailure {
  return {
    title: 'Import stopped',
    message: event.message,
    reason: event.reason,
    section: event.label,
    completed: event.completed,
    total: event.total,
    completedSections: event.completed_sections,
    fields: event.fields,
    requestId: event.request_id,
    retrySafe: event.retry_safe,
  };
}

const ACTION_LABEL: Record<Action, string> = { new: 'New', replace: 'Will replace', unchanged: 'No change' };

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Seconds since `active` turned on, so a long step shows it is still working. */
function useElapsed(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) { setSeconds(0); return undefined; }
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return seconds;
}

/** Indeterminate progress: the browser cannot report server-side progress, so show the step and the time taken. */
export function TransferProgress({ label, detail }: { label: string; detail?: string }) {
  const seconds = useElapsed(true);
  return (
    <div className={styles.progress} role="status" aria-live="polite">
      <p className={styles.progressHead}><strong>{label}</strong> <span>{seconds}s</span></p>
      <progress className={styles.bar} aria-label={label} />
      {detail ? <p className={styles.help}>{detail}</p> : null}
    </div>
  );
}

function TransferErrorNotice({ error }: { error: TransferFailure }) {
  const fields = Object.entries(error.fields ?? {});
  return (
    <Notice tone="error">
      <strong>{error.title}</strong>
      <p>{error.message}</p>
      {error.reason ? <p><strong>Details:</strong> {error.reason}</p> : null}
      {error.section ? <p><strong>Section:</strong> {error.section}{typeof error.completed === 'number' && typeof error.total === 'number' ? ` (${error.completed}/${error.total} items completed)` : ''}</p> : null}
      {error.completedSections?.length ? <p><strong>Completed:</strong> {error.completedSections.join(', ')}</p> : null}
      {fields.length ? (
        <ul>
          {fields.map(([field, message]) => <li key={field}><code>{field}</code>: {message}</li>)}
        </ul>
      ) : null}
      {error.retrySafe ? <p>Previously saved records were kept. Re-import the same ZIP to continue; saved records will be matched rather than duplicated.</p> : null}
      {error.requestId ? <small>Reference: {error.requestId}</small> : null}
    </Notice>
  );
}

function ImportLoadingScreen({ progress }: { progress: ImportProgressState }) {
  const elapsed = useElapsed(true);
  const total = progress.sections.reduce((sum, section) => sum + section.total, 0);
  const completed = progress.sections.reduce((sum, section) => sum + (section.status === 'complete' ? section.total : section.completed), 0);
  const completeSections = progress.sections.filter((section) => section.status === 'complete').length;
  return (
    <Modal id="content-import-loading-title" title="Importing content" onClose={() => undefined} hideClose className={styles.loadingCard}>
      <div aria-live="polite">
        <p>{progress.filename}</p>
        {progress.phase === 'uploading' ? (
          <>
            <progress className={styles.bar} aria-label="Uploading archive" />
            <p className={styles.help}>Uploading the ZIP. Nothing is written while the file is being sent.</p>
          </>
        ) : progress.phase === 'validating' || !progress.sections.length ? (
          <>
            <progress className={styles.bar} aria-label="Validating archive" />
            <p className={styles.help}>Upload complete. Checking the ZIP, images, record fields and settings. No content is changed during this step.</p>
          </>
        ) : (
          <>
            <progress className={styles.bar} aria-label="Import progress" value={completed} max={Math.max(total, 1)} />
            <p className={styles.help}>{completed} of {total} items processed · {completeSections} of {progress.sections.length} sections complete</p>
            <ul className={styles.loadingSteps} aria-label="Import section progress">
              {progress.sections.map((section) => (
                <li key={section.id} className={styles[`step_${section.status}`]}>
                  <span><strong>{section.label}</strong>{section.detail ? <small> · {section.detail}</small> : null}</span>
                  <span>{section.status === 'complete' ? 'Complete' : section.status === 'running' ? `${section.completed}/${section.total}` : 'Waiting'}</span>
                  {section.status !== 'complete' ? <progress className={styles.bar} aria-label={`${section.label} progress`} value={section.status === 'running' ? section.completed : 0} max={Math.max(section.total, 1)} /> : null}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className={styles.help}>Elapsed: {elapsed}s. Keep this page open until the server confirms that the import is complete.</p>
      </div>
    </Modal>
  );
}

function ChangeList({ changes }: { changes: PlanChange[] }) {
  if (!changes.length) return null;
  return (
    <ul className={styles.changeList}>
      {changes.map((change) => (
        <li key={change.field}>
          <code>{change.field}</code>: <span className={styles.was}>{change.from || '(empty)'}</span> → <span className={styles.now}>{change.to || '(empty)'}</span>
        </li>
      ))}
    </ul>
  );
}

/** Review screen: what the archive would add, replace and leave alone, before anything is written. */
export function ImportReview({ data, filename }: { data: Validated; filename: string }) {
  const plan = data.plan;
  const [filter, setFilter] = useState<'all' | Action>('all');
  const [search, setSearch] = useState('');
  const needle = search.trim().toLowerCase();
  const sections = useMemo(
    () =>
      (plan?.sections ?? [])
        .map((section) => ({
          ...section,
          rows: section.rows.filter(
            (row) => (filter === 'all' || row.action === filter) && (!needle || `${row.label} ${row.id} ${section.section}`.toLowerCase().includes(needle)),
          ),
        }))
        .filter((section) => section.total > 0 && (section.rows.length > 0 || (filter === 'all' && !needle))),
    [plan, filter, needle],
  );
  if (!plan) return <p>No comparison is available for this archive.</p>;
  const { totals } = plan;
  return (
    <div className={styles.review}>
      <h3>Review before importing: {filename}</h3>
      <ul className={styles.chips} aria-label="Import summary">
        <li className={styles.chipNew}><strong>{totals.new}</strong> new</li>
        <li className={styles.chipReplace}><strong>{totals.replace}</strong> will be replaced</li>
        <li className={styles.chipSame}><strong>{totals.unchanged}</strong> unchanged</li>
        <li className={styles.chipSame}><strong>{plan.deletes}</strong> deleted</li>
      </ul>
      <p className={styles.help}>Nothing is deleted. Records are matched by ID, then by slug or key. Settings groups listed below overwrite the current values.</p>
      {totals.no_id > 0 ? (
        <p className={styles.warn} role="note">
          {totals.no_id} record{totals.no_id === 1 ? ' has' : 's have'} no ID or natural key. The importer assigns stable IDs based on this ZIP, so retrying the same archive will update these records instead of adding duplicate copies.
        </p>
      ) : null}
      {data.missing_assets?.length ? <p className={styles.warn} role="note">{data.missing_assets.length} media record(s) have no image file in the archive and will be skipped.</p> : null}
      {data.storage_error ? (
        <Notice tone="error"><strong>Images cannot be saved, so this import is blocked.</strong> {data.storage_error} Then choose the ZIP again.</Notice>
      ) : null}
      <div className={styles.reviewTools}>
        <Field kind="select" label="Show" value={filter} onChange={(event) => setFilter(event.target.value as 'all' | Action)}>
          <option value="all">Everything</option>
          <option value="new">New only</option>
          <option value="replace">Replaced only</option>
          <option value="unchanged">Unchanged only</option>
        </Field>
        <Field type="search" label="Search records" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {sections.map((section) => (
        <details key={section.section} className={styles.reviewSection} open={section.replace + section.new > 0 && sections.length <= 3}>
          <summary>
            <strong>{section.section}</strong> ({section.total}): {section.new} new, {section.replace} replaced, {section.unchanged} unchanged
            {section.no_id ? `, ${section.no_id} without ID` : ''}
          </summary>
          <ul className={styles.rows}>
            {section.rows.map((row, index) => (
              <li key={`${row.id}-${index}`}>
                <span className={styles[`badge_${row.action}`]}>{ACTION_LABEL[row.action]}</span> <strong>{row.label}</strong>
                {row.no_id ? <small> (no ID: given a stable import ID)</small> : null}
                {row.action === 'replace' ? <ChangeList changes={row.changes} /> : null}
              </li>
            ))}
          </ul>
          {section.truncated ? <p className={styles.help}>Only the first {section.rows.length} records are listed; the counts above cover all {section.total}.</p> : null}
        </details>
      ))}
      {sections.length === 0 ? <p>Nothing matches.</p> : null}
      {plan.settings.length ? (
        <details className={styles.reviewSection}>
          <summary><strong>Settings</strong>: {plan.settings.filter((g) => g.changed > 0).length} of {plan.settings.length} groups change</summary>
          {plan.settings.map((group) => (
            <div key={group.group}>
              <h4>{group.group}: {group.changed === 0 ? 'no change' : `${group.changed} of ${group.total} values change`}</h4>
              <ChangeList changes={group.changes} />
            </div>
          ))}
        </details>
      ) : null}
      {data.styles_included ? <p className={styles.help}>styles/ is reference only and is not imported.</p> : null}
    </div>
  );
}

function ImportResultView({ result }: { result: ImportResult }) {
  const rows = Object.entries(result.counts).filter(([, count]) => count > 0);
  const created = Object.values(result.created ?? {}).reduce((sum, n) => sum + n, 0);
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  return (
    <div className={styles.success} role="status">
      <strong>Import finished: {created} added, {total - created} existing records checked.</strong>
      <ul className={styles.rows}>
        {rows.map(([name, count]) => (
          <li key={name}>
            <strong>{name}</strong>: {result.created?.[name] ?? 0} added, {count - (result.created?.[name] ?? 0)} existing records checked
          </li>
        ))}
      </ul>
      {result.missing_assets.length ? <p>{result.missing_assets.length} media record(s) were skipped because the archive had no image file for them.</p> : null}
    </div>
  );
}

export function ContentTransferPanel({ canRead, canWrite }: { canRead: boolean; canWrite: boolean }) {
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [review, setReview] = useState<Validated | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportError, setExportError] = useState<TransferFailure | null>(null);
  const [applyError, setApplyError] = useState<TransferFailure | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgressState | null>(null);
  const importProgressRef = useRef<ImportProgressState | null>(null);

  const updateImportProgress = (update: (current: ImportProgressState | null) => ImportProgressState | null) => {
    const next = update(importProgressRef.current);
    importProgressRef.current = next;
    setImportProgress(next);
  };

  const handleImportEvent = (event: ImportEvent) => {
    if (event.type === 'started') {
      updateImportProgress((current) => ({
        filename: current?.filename ?? file?.name ?? 'content archive',
        phase: 'validating',
        sections: [],
      }));
      return;
    }
    if (event.type === 'plan') {
      updateImportProgress((current) => current ? ({
        ...current,
        phase: 'processing',
        sections: event.sections.map((section) => ({ ...section, completed: 0, status: 'pending' })),
      }) : current);
      return;
    }
    if (event.type === 'heartbeat') return;
    if (event.type === 'section_started' || event.type === 'section_progress' || event.type === 'section_completed') {
      updateImportProgress((current) => current ? ({
        ...current,
        sections: current.sections.map((section) => section.id !== event.section ? section : ({
          ...section,
          total: event.total,
          completed: event.completed,
          status: event.type === 'section_completed' ? 'complete' : 'running',
        })),
      }) : current);
    }
  };

  const download = async (path: string, filename: string, label: string) => {
    setExporting(label);
    setExportNote(null);
    setExportError(null);
    try {
      const blob = await apiClient.getBlob(path, { timeoutMs: 300_000 });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Do not revoke synchronously: some browsers start reading the object URL after click returns.
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setExportNote(`${filename} downloaded (${formatBytes(blob.size)}).`);
    } catch (error) {
      setExportError(describeTransferError(error, 'Export could not be prepared'));
    } finally {
      setExporting(null);
    }
  };

  const check = useMutation({
    mutationFn: async (chosen: File) => {
      const body = new FormData();
      body.append('file', chosen);
      return apiClient.post<Validated>('/admin/content-transfer/validate', body, { timeoutMs: 300_000 });
    },
    onSuccess: (data) => { setReview(data); setResult(null); setApplyError(null); },
  });
  const apply = useMutation({
    mutationFn: async (chosen: File) => {
      const body = new FormData();
      body.append('file', chosen);
      const terminal = await apiClient.postStream<ImportEvent>(
        '/admin/content-transfer/import-stream',
        body,
        handleImportEvent,
        { timeoutMs: 300_000 },
      );
      if (terminal?.type === 'failed') throw new ImportStreamFailure(failureFromEvent(terminal));
      if (terminal?.type !== 'complete') {
        throw new ApiError(0, 'stream_interrupted', 'The server did not confirm that the import finished. Re-run the same ZIP to continue safely.');
      }
      return terminal.result;
    },
    onSuccess: (data) => {
      setResult(data);
      setReview(null);
      setFile(null);
      setApplyError(null);
      setImportProgress(null);
      importProgressRef.current = null;
      void client.invalidateQueries({ queryKey: ['admin', 'content'] });
    },
    onError: (error) => {
      const failure = describeTransferError(error, 'Import could not be completed');
      const current = importProgressRef.current;
      if (current) {
        failure.completedSections ??= current.sections.filter((section) => section.status === 'complete').map((section) => section.label);
        const active = current.sections.find((section) => section.status === 'running');
        if (active && !failure.section) {
          failure.section = active.label;
          failure.completed = active.completed;
          failure.total = active.total;
        }
      }
      setApplyError(failure);
      setImportProgress(null);
      importProgressRef.current = null;
    },
  });
  const busy = exporting !== null || check.isPending || apply.isPending;
  const reset = () => {
    setFile(null);
    setReview(null);
    setResult(null);
    setApplyError(null);
    setExportError(null);
    setImportProgress(null);
    importProgressRef.current = null;
    check.reset();
    apply.reset();
  };

  const confirmImport = async () => {
    if (!file || !review?.plan) return;
    const { totals } = review.plan;
    const warning = totals.no_id ? ` ${totals.no_id} record(s) without IDs will receive stable import IDs so a retry of this ZIP will not duplicate them.` : '';
    const ok = await dialogs.confirm(
      `Import ${file.name}? ${totals.new} new record(s) will be added and ${totals.replace} existing record(s) replaced. Nothing is deleted.${warning}`,
      { confirmLabel: 'Import' },
    );
    if (ok) {
      setApplyError(null);
      setImportProgress({ filename: file.name, phase: 'uploading', sections: [] });
      importProgressRef.current = { filename: file.name, phase: 'uploading', sections: [] };
      apply.mutate(file);
    }
  };

  return (
    <section className={styles.transfer} aria-labelledby="content-transfer-heading" aria-busy={busy}>
      <div>
        <h2 id="content-transfer-heading">Export / import content</h2>
        <p className={styles.help}>Back up or move your website content as one ZIP. Importing only adds or updates, and you review every change first.</p>
      </div>
      <div className={styles.actions}>
        <Button variant="outline" disabled={!canRead || busy} onClick={() => void download('/admin/content-transfer/export', 'bloomwell-content-export.zip', 'Preparing the full export')}>Export all content</Button>
        <Button variant="outline" disabled={!canRead || busy} onClick={() => void download('/admin/content-transfer/sample', 'bloomwell-content-sample.zip', 'Preparing the sample ZIP')}>Download sample ZIP</Button>
        {canWrite && (
          <label className={styles.fileButton} aria-disabled={busy}>
            Choose ZIP
            <input
              type="file"
              accept=".zip,application/zip"
              hidden
              disabled={busy}
              onChange={(event) => {
                const chosen = event.target.files?.[0] ?? null;
                event.target.value = '';
                reset();
                setFile(chosen);
                if (chosen) check.mutate(chosen);
              }}
            />
          </label>
        )}
      </div>
      <ExportSectionPicker
        disabled={!canRead || busy}
        onExport={(ids) => void download(`/admin/content-transfer/export?sections=${encodeURIComponent(ids.join(','))}`, 'bloomwell-content-selection.zip', 'Preparing the selected sections')}
      />
      {exporting ? <TransferProgress label={exporting} detail="Collecting records and image files into a ZIP. Large sites can take a minute." /> : null}
      {exportNote ? <p className={styles.success} role="status">{exportNote}</p> : null}
      {exportError ? <TransferErrorNotice error={exportError} /> : null}
      {file && check.isPending ? <TransferProgress label={`Checking ${file.name} (${formatBytes(file.size)})`} detail="Uploading, validating, then comparing with your live content. Nothing is changed yet." /> : null}
      {check.isError ? <TransferErrorNotice error={describeTransferError(check.error, 'ZIP validation failed')} /> : null}
      {review && file && !apply.isPending ? (
        <div className={styles.preview}>
          <ImportReview data={review} filename={file.name} />
          <div className={styles.rowActions}>
            <Button disabled={Boolean(review.storage_error)} onClick={() => void confirmImport()}>Apply import</Button>
            <Button variant="outline" onClick={reset}>Cancel</Button>
          </div>
        </div>
      ) : null}
      {applyError ? <TransferErrorNotice error={applyError} /> : null}
      {result ? <ImportResultView result={result} /> : null}
      {importProgress ? <ImportLoadingScreen progress={importProgress} /> : null}
    </section>
  );
}
