import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { apiClient } from '@shared/lib/api/client';
import { dialogs } from '@shared/lib/dialogs';
import { ExportSectionPicker, type ArchivePreviewData } from './ContentSections';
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
type Validated = ArchivePreviewData & { plan?: TransferPlan; missing_assets?: string[]; archive_bytes?: number };
type ImportResult = { counts: Record<string, number>; created?: Record<string, number>; missing_assets: string[] };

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
      <progress aria-label={label} />
      <p><strong>{label}</strong> <span>{seconds}s</span></p>
      {detail ? <p className={styles.help}>{detail}</p> : null}
    </div>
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
          {totals.no_id} record{totals.no_id === 1 ? ' has' : 's have'} no ID, so {totals.no_id === 1 ? 'it' : 'they'} cannot be matched and will be added as new copies. Importing the same file twice adds them twice. Add the record&apos;s <code>id</code> from an export to update it instead.
        </p>
      ) : null}
      {data.missing_assets?.length ? <p className={styles.warn} role="note">{data.missing_assets.length} media record(s) have no image file in the archive and will be skipped.</p> : null}
      <div className={styles.reviewTools}>
        <label>
          Show
          <select value={filter} onChange={(event) => setFilter(event.target.value as 'all' | Action)}>
            <option value="all">Everything</option>
            <option value="new">New only</option>
            <option value="replace">Replaced only</option>
            <option value="unchanged">Unchanged only</option>
          </select>
        </label>
        <label>
          Search records
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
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
                {row.no_id ? <small> (no ID: added as a new copy)</small> : null}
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
      <strong>Import finished: {created} added, {total - created} updated.</strong>
      <ul className={styles.rows}>
        {rows.map(([name, count]) => (
          <li key={name}>
            <strong>{name}</strong>: {result.created?.[name] ?? 0} added, {count - (result.created?.[name] ?? 0)} updated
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
  const [exportError, setExportError] = useState<string | null>(null);

  const download = async (path: string, filename: string, label: string) => {
    setExporting(label);
    setExportNote(null);
    setExportError(null);
    try {
      const blob = await apiClient.getBlob(path);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setExportNote(`${filename} downloaded (${formatBytes(blob.size)}).`);
    } catch {
      setExportError('The export failed. Check your connection and try again.');
    } finally {
      setExporting(null);
    }
  };

  const check = useMutation({
    mutationFn: async (chosen: File) => {
      const body = new FormData();
      body.append('file', chosen);
      return apiClient.post<Validated>('/admin/content-transfer/validate', body);
    },
    onSuccess: (data) => { setReview(data); setResult(null); },
  });
  const apply = useMutation({
    mutationFn: async (chosen: File) => {
      const body = new FormData();
      body.append('file', chosen);
      return apiClient.post<ImportResult>('/admin/content-transfer/import', body);
    },
    onSuccess: (data) => {
      setResult(data);
      setReview(null);
      setFile(null);
      void client.invalidateQueries({ queryKey: ['admin', 'content'] });
    },
  });
  const busy = exporting !== null || check.isPending || apply.isPending;
  const reset = () => { setFile(null); setReview(null); setResult(null); check.reset(); apply.reset(); };

  const confirmImport = async () => {
    if (!file || !review?.plan) return;
    const { totals } = review.plan;
    const warning = totals.no_id ? ` ${totals.no_id} record(s) without an ID will be added as new copies.` : '';
    const ok = await dialogs.confirm(
      `Import ${file.name}? ${totals.new} new record(s) will be added and ${totals.replace} existing record(s) replaced. Nothing is deleted.${warning}`,
      { confirmLabel: 'Import' },
    );
    if (ok) apply.mutate(file);
  };

  return (
    <section className={styles.transfer} aria-labelledby="content-transfer-heading" aria-busy={busy}>
      <div>
        <h2 id="content-transfer-heading">Export / import all content</h2>
        <p className={styles.help}>Export services, hero media, pages including privacy content, careers, articles, settings and every other writable public-site record in one structured ZIP. Imports add or update records and never delete records missing from the archive. You review exactly what will change before anything is written.</p>
      </div>
      <div className={styles.rowActions}>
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
      {exportError ? <p className={styles.error} role="alert">{exportError}</p> : null}
      {file && check.isPending ? <TransferProgress label={`Checking ${file.name} (${formatBytes(file.size)})`} detail="Uploading, validating, then comparing with your live content. Nothing is changed yet." /> : null}
      {check.isError ? <p className={styles.error} role="alert">This ZIP could not be read. Check that it is a Bloomwell sample or export ZIP and try again.</p> : null}
      {review && file && !apply.isPending ? (
        <div className={styles.preview}>
          <ImportReview data={review} filename={file.name} />
          <div className={styles.rowActions}>
            <Button onClick={() => void confirmImport()}>Apply import</Button>
            <Button variant="outline" onClick={reset}>Cancel</Button>
          </div>
        </div>
      ) : null}
      {apply.isPending && file ? <TransferProgress label={`Importing ${file.name}`} detail="Writing records and images. Keep this page open until it finishes." /> : null}
      {apply.isError ? <p className={styles.error} role="alert">The import failed and was stopped. Some records may already have been written; run the review again to see what is left.</p> : null}
      {result ? <ImportResultView result={result} /> : null}
    </section>
  );
}
