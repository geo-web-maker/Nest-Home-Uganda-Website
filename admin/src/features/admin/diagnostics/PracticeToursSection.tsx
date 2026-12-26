import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ButtonGroup } from '@shared/components/dialogs/ButtonGroup';
import { Notice } from '@shared/components/dialogs/Notice';
import { SectionHeader } from '@shared/components/dialogs/SectionHeader';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Checkbox';
import { apiClient } from '@shared/lib/api/client';
import { friendlyError } from '../../../admin-native/connection';
import { ADMIN_NAV } from '../nav';
import { FilterTabs } from '../../../components/admin/FilterTabs';
import { Pagination } from '../../../components/admin/Pagination';
import styles from './Diagnostics.module.css';
import { TestLinkCard } from './TestLinkCard';
import { demoTarget, type DemoTarget } from '../../../shared/guide/sections';

type Item = {
  target: DemoTarget;
  app: 'admin' | 'nurse';
  key: string;
  ran_at: string | null;
  skipped: number;
  missing: number;
  passed_at: string | null;
};
type Checklist = { released: boolean; items: Item[] };

const TARGETS: { id: DemoTarget; label: string }[] = [
  { id: 'desktopBrowser', label: 'Desktop browser' },
  { id: 'phoneBrowser', label: 'Phone browser' },
  { id: 'androidNurse', label: 'Nurse Android app' },
  { id: 'androidAdmin', label: 'Admin Android app' },
];

const PAGE_SIZE = 10;

/** Owner sign-off of the practice tours. A box opens only after that section was finished on that device. */
export function PracticeToursSection() {
  const { t } = useTranslation('admin');
  const [list, setList] = useState<Checklist | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const here = demoTarget('admin');
  const [target, setTarget] = useState<DemoTarget>(here ?? 'desktopBrowser');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      setList(await apiClient.get<Checklist>('/admin/guide-checks'));
    } catch (reason) {
      setError(friendlyError(reason, 'The tour checklist could not be loaded.'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const tick = async (item: Item, passed: boolean) => {
    setBusy(true);
    setError('');
    try {
      setList(await apiClient.put<Checklist>('/admin/guide-checks', { target: item.target, app: item.app, key: item.key, passed }));
    } catch (reason) {
      setError(friendlyError(reason, 'The tick was not saved.'));
    } finally {
      setBusy(false);
    }
  };

  const name = (item: Item) => {
    if (item.app === 'nurse') return `Nurse: ${item.key.replaceAll('-', ' ')}`;
    const nav = ADMIN_NAV.find((entry) => entry.path === item.key);
    return `Admin: ${nav ? t(`nav.${nav.labelKey}`) : item.key}`;
  };

  const detail = (item: Item) => {
    if (!item.ran_at) return 'Not gone through yet';
    const notes = [
      item.missing ? `${item.missing} target${item.missing === 1 ? '' : 's'} not found` : '',
      item.skipped ? `${item.skipped} action${item.skipped === 1 ? '' : 's'} skipped` : '',
    ].filter(Boolean);
    return `Gone through ${new Date(item.ran_at).toLocaleString()}${notes.length ? ` · ${notes.join(' · ')}` : ''}`;
  };

  const items = list?.items.filter((item) => item.target === target) ?? [];
  const current = Math.min(page, Math.max(1, Math.ceil(items.length / PAGE_SIZE)));
  const tabs = TARGETS.map(({ id, label }) => {
    const rows = list?.items.filter((item) => item.target === id) ?? [];
    return { value: id, label: `${label} (${rows.filter((item) => item.passed_at).length}/${rows.length})` };
  });

  return (
    <section className={styles.panel} aria-labelledby="practice-tours-heading">
      <SectionHeader
        title="Practice tours"
        note="Go through each section from the Guide on each device, then tick it if it was clean. Tours open for everyone when every box is ticked."
      />
      <p className={styles.help}>
        Run the tours from the <Link to="/guide">admin Guide</Link> and from the Guide in the nurse app (sign in with a
        test nurse account). {here
          ? `This device counts as: ${TARGETS.find((target) => target.id === here)?.label}.`
          : 'Tablets do not count towards any of the four checks.'}
      </p>
      <TestLinkCard />
      {error ? <Notice tone="error"><p>{error}</p></Notice> : null}
      {list?.released ? <Notice tone="success"><p>Every section is ticked. Practice tours are open to everyone.</p></Notice> : null}
      <div className={styles.block}>
        <h3>Sign-off checklist</h3>
        {list ? (
          <>
            <FilterTabs label="Device" tabs={tabs} value={target} onChange={(value) => { setTarget(value as DemoTarget); setPage(1); }} controls="practice-checklist" />
            <ul id="practice-checklist" className={styles.checkList}>
              {items.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((item) => (
                <li className={styles.row} key={`${item.app}|${item.key}`}>
                  <Checkbox
                    label={name(item)}
                    checked={Boolean(item.passed_at)}
                    disabled={busy || !item.ran_at}
                    onChange={(event) => void tick(item, event.target.checked)}
                  />
                  <p className={styles.help}>{detail(item)}</p>
                </li>
              ))}
            </ul>
            <Pagination
              page={current}
              pageSize={PAGE_SIZE}
              total={items.length}
              onChange={setPage}
              labels={{ nav: 'Checklist pages', previous: 'Previous', next: 'Next', summary: (from, to, total) => `${from} to ${to} of ${total}` }}
            />
          </>
        ) : null}
        <ButtonGroup flush>
          <Button variant="outline" onClick={() => void load()} disabled={busy}>{busy ? 'Working…' : 'Refresh'}</Button>
        </ButtonGroup>
      </div>
    </section>
  );
}
