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
type Checklist = { released: boolean; closed: string[]; items: Item[] };
type Section = Pick<Item, 'app' | 'key'>;

const TARGETS: { id: DemoTarget; label: string }[] = [
  { id: 'desktopBrowser', label: 'Desktop browser' },
  { id: 'phoneBrowser', label: 'Phone browser' },
  { id: 'androidNurse', label: 'Nurse Android app' },
  { id: 'androidAdmin', label: 'Admin Android app' },
];

const PAGE_SIZE = 10;

/** Opens and closes tour sections, and records the owner's sign-off of each one on each device. */
export function PracticeToursSection() {
  const { t } = useTranslation('admin');
  const [list, setList] = useState<Checklist | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const here = demoTarget('admin');
  const [target, setTarget] = useState<DemoTarget>(here ?? 'desktopBrowser');
  const [page, setPage] = useState(1);
  const [openPage, setOpenPage] = useState(1);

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

  const setOpen = async (section: Section, open: boolean) => {
    setBusy(true);
    setError('');
    try {
      setList(await apiClient.put<Checklist>('/admin/guide-checks/open', { app: section.app, key: section.key, open }));
    } catch (reason) {
      setError(friendlyError(reason, open ? 'The section was not opened.' : 'The section was not closed.'));
    } finally {
      setBusy(false);
    }
  };

  const name = (item: Section) => {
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
  // Each section once, whichever devices it is checked on.
  const sections = [...new Map((list?.items ?? []).map((item) => [`${item.app}|${item.key}`, item])).values()];
  const openCurrent = Math.min(openPage, Math.max(1, Math.ceil(sections.length / PAGE_SIZE)));
  const closed = list?.closed ?? [];
  const tabs = TARGETS.map(({ id, label }) => {
    const rows = list?.items.filter((item) => item.target === id) ?? [];
    return { value: id, label: `${label} (${rows.filter((item) => item.passed_at).length}/${rows.length})` };
  });

  return (
    <section className={styles.panel} aria-labelledby="practice-tours-heading">
      <SectionHeader
        title="Practice tours"
        note="Tours are open to everyone. Close a section here if it has a problem, and open it again when it is fixed."
      />
      <p className={styles.help}>
        Run the tours from the <Link to="/guide">admin Guide</Link> and from the Guide in the nurse app (sign in with a
        test nurse account). {here
          ? `This device counts as: ${TARGETS.find((target) => target.id === here)?.label}.`
          : 'Tablets do not count towards any of the four checks.'}
      </p>
      <TestLinkCard />
      {error ? <Notice tone="error"><p>{error}</p></Notice> : null}
      {list ? (
        <div className={styles.block}>
          <h3>Open sections</h3>
          <p className={styles.help} role="status">
            {closed.length ? `${closed.length} of ${sections.length} closed.` : `All ${sections.length} sections are open.`} Untick
            a section to close it. Users see the change the next time they open the Guide.
          </p>
          <ul className={styles.checkList}>
            {sections.slice((openCurrent - 1) * PAGE_SIZE, openCurrent * PAGE_SIZE).map((section) => {
              const open = !closed.includes(`${section.app}|${section.key}`);
              return (
                <li className={styles.row} key={`${section.app}|${section.key}`}>
                  <Checkbox
                    label={`Open ${name(section)}`}
                    checked={open}
                    disabled={busy}
                    onChange={(event) => void setOpen(section, event.target.checked)}
                  />
                  {open ? null : <p className={styles.help}>Closed to users. You and test accounts can still run it.</p>}
                </li>
              );
            })}
          </ul>
          <Pagination
            page={openCurrent}
            pageSize={PAGE_SIZE}
            total={sections.length}
            onChange={setOpenPage}
            labels={{ nav: 'Open section pages', previous: 'Previous', next: 'Next', summary: (from, to, total) => `${from} to ${to} of ${total}` }}
          />
        </div>
      ) : null}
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
