import { Notice } from '@shared/components/dialogs/Notice';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import styles from './ContentPage.module.css';

type Section = { id: string; group: string; label: string; description: string; count: number };

export type ArchivePreviewData = {
  counts: Record<string, number>;
  settings_groups?: string[];
  styles_included?: boolean;
  manifest?: { version?: number };
  missing_assets?: string[];
  archive_bytes?: number;
  plan?: unknown;
};

/** Pick which sections to export. Sections are grouped and can be searched by name or description. */
export function ExportSectionPicker({ disabled, onExport }: { disabled: boolean; onExport: (ids: string[]) => void }) {
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const sections = useQuery({
    queryKey: ['admin', 'content-transfer', 'sections'],
    queryFn: () => apiClient.get<Section[]>('/admin/content-transfer/sections'),
    enabled: !disabled && open,
  });
  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const map = new Map<string, Section[]>();
    for (const item of Array.isArray(sections.data) ? sections.data : []) {
      if (needle && !`${item.label} ${item.description} ${item.group}`.toLowerCase().includes(needle)) continue;
      map.set(item.group, [...(map.get(item.group) ?? []), item]);
    }
    return [...map.entries()];
  }, [sections.data, search]);
  const toggle = (ids: string[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  if (disabled) return null;
  return (
    <details className={styles.picker} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Export only some sections</summary>
      <div className={styles.pickerBody}>
        <input
          className={styles.control}
          type="search"
          aria-label="Search sections"
          placeholder="Search sections"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {sections.isLoading ? <p className={styles.help} role="status">Loading sections…</p> : null}
        {sections.isError ? <Notice tone="error">The section list could not be loaded. Close this panel and open it again.</Notice> : null}
        {sections.data && groups.length === 0 ? <p>No sections match your search.</p> : null}
        {groups.map(([group, items]) => (
          <fieldset key={group} className={styles.group}>
            <legend>{group}</legend>
            <div className={styles.groupActions}>
              <Button type="button" variant="outline" size="compact" className={styles.textButton} aria-label={`Select all in ${group}`} onClick={() => toggle(items.map((i) => i.id), true)}>
                Select all
              </Button>
              <Button type="button" variant="outline" size="compact" className={styles.textButton} aria-label={`Clear ${group}`} onClick={() => toggle(items.map((i) => i.id), false)}>
                Clear
              </Button>
            </div>
            <div className={styles.options}>
              {items.map((item) => (
                <Checkbox
                  key={item.id}
                  className={styles.option}
                  checked={chosen.has(item.id)}
                  onChange={(event) => toggle([item.id], event.target.checked)}
                  label={<><strong>{item.label}</strong> ({item.count})<small>{item.description}</small></>}
                />
              ))}
            </div>
          </fieldset>
        ))}
        <div className={styles.pickerFooter}>
          <Button disabled={chosen.size === 0} onClick={() => onExport([...chosen])}>
            Export selected ({chosen.size})
          </Button>
        </div>
      </div>
    </details>
  );
}

/** What a validated archive contains, searchable by section name. */
export function ArchivePreview({ data }: { data: ArchivePreviewData }) {
  const [search, setSearch] = useState('');
  const rows = [
    ...Object.entries(data.counts).map(([name, count]) => ({ name, detail: `${count} record${count === 1 ? '' : 's'}` })),
    ...(data.settings_groups ?? []).map((name) => ({ name: `settings: ${name}`, detail: 'settings group' })),
    ...(data.styles_included ? [{ name: 'styles', detail: 'reference only, not imported' }] : []),
  ].filter((row) => !search.trim() || `${row.name} ${row.detail}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div>
      <label>
        Search archive
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <ul>
        {rows.map((row) => (
          <li key={row.name}>
            <strong>{row.name}</strong>: {row.detail}
          </li>
        ))}
      </ul>
      {rows.length === 0 ? <p>Nothing matches.</p> : null}
    </div>
  );
}
