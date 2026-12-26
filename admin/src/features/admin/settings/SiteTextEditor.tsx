import { Notice } from '@shared/components/dialogs/Notice';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fieldProblems } from '../../../admin-native/connection';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { apiClient } from '@shared/lib/api/client';
import type { SettingEntry } from './types';
import styles from './SettingsPage.module.css';

type Props = { overrides: Record<string, string>; canWrite: boolean };

/** "site.about.storyHeading" -> section "site.about" shown as "About". */
function sectionOf(key: string): string {
  return key.split('.').slice(0, 2).join('.');
}
function sectionLabel(section: string): string {
  const name = section.split('.')[1] ?? section;
  return name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}
function keyLabel(key: string): string {
  return key.split('.').slice(2).join(' > ');
}

/**
 * Page-by-page editor for built-in wording. Every entry shows the built-in text; typing replaces it and
 * clearing the box restores it. Saved as `text.overrides`, so it also travels in the content export.
 */
export function SiteTextEditor({ overrides, canWrite }: Props) {
  const { t } = useTranslation('admin');
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [edited, setEdited] = useState<Record<string, string>>({});
  const registry = useQuery({
    queryKey: ['admin', 'settings', 'text-registry'],
    queryFn: () => apiClient.get<Record<string, string>>('/admin/settings/text/registry'),
  });
  const sections = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const key of Object.keys(registry.data ?? {})) {
      const needle = search.trim().toLowerCase();
      if (needle && !`${key} ${registry.data?.[key] ?? ''} ${overrides[key] ?? ''}`.toLowerCase().includes(needle)) continue;
      const section = sectionOf(key);
      groups.set(section, [...(groups.get(section) ?? []), key]);
    }
    return [...groups.entries()];
  }, [registry.data, search, overrides]);

  const save = useMutation({
    mutationFn: () => {
      const next: Record<string, string> = { ...overrides };
      for (const [key, value] of Object.entries(edited)) {
        if (value.trim() === '' || value === registry.data?.[key]) delete next[key];
        else next[key] = value;
      }
      return apiClient.patch<SettingEntry[]>('/admin/settings/text', { overrides: next });
    },
    onSuccess: () => {
      setEdited({});
      void client.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
  });

  if (registry.isError) return <Notice tone="error">{t('settings.error')}</Notice>;
  if (!registry.data) return <p>{t('settings.loading')}</p>;
  const dirty = Object.keys(edited).length > 0;
  return (
    <form
      className={styles.fields}
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <p className={styles.note}>{t('settings.textNote')}</p>
      <Field
        label={t('settings.textSearch')}
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {sections.length === 0 ? <p>{t('settings.textNoMatch')}</p> : null}
      {sections.map(([section, keys]) => (
        <details key={section} open={search.trim() !== ''}>
          <summary>
            {sectionLabel(section)} ({keys.length})
          </summary>
          {keys.map((key) => {
            const builtIn = registry.data?.[key] ?? '';
            const value = edited[key] ?? overrides[key] ?? '';
            return (
              <Field
                key={key}
                kind="textarea"
                rows={builtIn.length > 90 ? 3 : 1}
                label={keyLabel(key)}
                placeholder={builtIn}
                value={value}
                disabled={!canWrite}
                onChange={(event) => setEdited((current) => ({ ...current, [key]: event.target.value }))}
              />
            );
          })}
        </details>
      ))}
      {save.isError && <Notice tone="error">{fieldProblems(save.error) ?? t('settings.saveError')}</Notice>}
      <div className={styles.actions}>
        {canWrite && (
          <Button type="submit" disabled={save.isPending || !dirty}>
            {save.isPending ? t('settings.saving') : t('settings.save')}
          </Button>
        )}
      </div>
    </form>
  );
}
