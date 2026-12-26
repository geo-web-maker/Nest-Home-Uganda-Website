import { Button } from '@shared/components/ui/Button';
import { Field } from '@shared/components/ui/Field';
import { Notice } from '@shared/components/dialogs/Notice';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/admin/PageHeader';
import { useAuth } from '../features/admin/auth/useAuth';
import { adminGuideTopicsForUser } from './topics';
import { DemoHost } from '../shared/guide/DemoHost';
import { useDemoAccess } from '../shared/guide/useDemoAccess';
import { apiClient } from '@shared/lib/api/client';
import { DEMO_COPY } from '../shared/guide/copy';
import { dialogs } from '@shared/lib/dialogs';
import { confirmDemoSwitch } from '../shared/guide/confirmSwitch';
import { guideProgress } from '../shared/guide/progress';
import { ADMIN_TOURS } from './tours';
import { hasScopes } from '../features/admin/auth/hasScopes';
import { ADMIN_NAV } from '../features/admin/nav';
import { useOpenSosPriority } from '../features/admin/care/useOpenSosCount';
import { ADMIN_GUIDE_COPY as copy } from './copy';
import styles from './GuidePage.module.css';

const GROUPS = ['website', 'careOperations', 'monitoring', 'safety', 'setup'] as const;

export function GuidePage() {
  const { t } = useTranslation('admin');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeTour, setActiveTour] = useState<string | null>(null);
  const [demoError, setDemoError] = useState('');
  const { canLaunch, testing, record, recordError, isClosed, blocked, done, updated, progressError } = useDemoAccess(apiClient, 'admin');
  const canReadSos = hasScopes(user, ['alerts:read']);
  const demoScopes = useMemo(() => user?.is_superadmin
    ? [...new Set(ADMIN_NAV.filter((item) => !item.superadminOnly).flatMap((item) => [
      ...item.scopes, ...(item.path === '/settings' ? ['settings:read'] : []),
    ]))]
    : user?.scopes ?? [], [user]);
  const sosPriority = useOpenSosPriority(canReadSos);
  const openSosCount = sosPriority.count;
  const liveSosPending = canReadSos && openSosCount > 0;
  const sosQueueUnverified = canReadSos && sosPriority.status === 'error';
  const startDemo = (tour: string) => {
    void confirmDemoSwitch(() => setActiveTour(tour), (message) => dialogs.confirm(message));
  };
  const topics = useMemo(() => adminGuideTopicsForUser(user), [user]);
  const tourKeys = useMemo(() => {
    const withTour = new Set(ADMIN_TOURS.map((tour) => tour.key));
    return topics.map((topic) => topic.path).filter((path) => withTour.has(path));
  }, [topics]);
  const overall = guideProgress(tourKeys, done, blocked);
  const nextTopic = topics.find((topic) => topic.path === overall.next);
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = topics.filter((topic) => {
    const title = t(`nav.${topic.titleKey}`);
    const group = t(`groups.${topic.group}`);
    return `${title} ${topic.summary} ${group}`.toLocaleLowerCase().includes(normalized);
  });

  return <section className={styles.page}>
    <PageHeader title={copy.title} />
    <p className={styles.intro}>{copy.intro}</p>
    {sosQueueUnverified && <div className={styles.liveSosPriority} role="alert">
      <div><strong>Live SOS status could not be verified.</strong><span> You can still practice, but leave practice to check the live safety queue.</span></div>
      <Button variant="outline" type="button" onClick={() => navigate('/care/sos')}>Open live SOS console</Button>
    </div>}
    {liveSosPending && <div className={styles.liveSosPriority} role="alert">
      <div><strong>{openSosCount} live SOS {openSosCount === 1 ? 'case needs' : 'cases need'} attention.</strong><span> Handle the real safety queue before starting a practice tour.</span></div>
      <Button variant="outline" type="button" onClick={() => navigate('/care/sos')}>Open live SOS console</Button>
    </div>}
    <section className={styles.tourNotice} aria-labelledby="guide-tour-title">
      <div>
        <h2 id="guide-tour-title">{copy.toursTitle}</h2>
        <p>{copy.toursNotice}</p>
      </div>
      <Button variant="outline" type="button" className={styles.disabledAction} disabled={!canLaunch || liveSosPending || topics.every((topic) => blocked.includes(topic.path))} onClick={() => startDemo('all')}>{copy.fullTour}</Button>
      {!canLaunch && <p className={styles.gate} role="note">{DEMO_COPY.notAvailable}</p>}
      {recordError && <Notice tone="error">{recordError}</Notice>}
      {overall.total > 0 && <div className={styles.progress}>
        <p>{overall.complete ? `All ${overall.total} sections done.` : `${overall.finished} of ${overall.total} sections done`}</p>
        <progress aria-label="Practice progress" max={overall.total} value={overall.finished} />
        {nextTopic && <Button type="button" disabled={!canLaunch || liveSosPending} onClick={() => startDemo(nextTopic.path)}>{`${overall.finished ? 'Continue' : 'Start'}: ${t(`nav.${nextTopic.titleKey}`)}`}</Button>}
      </div>}
      {progressError && <Notice tone="error">{progressError}</Notice>}
    </section>
    <Field className={styles.search} label={copy.searchLabel} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.searchPlaceholder} />
    {filtered.length === 0 ? <p className={styles.empty} role="status">{copy.noResults}</p> : GROUPS.map((group) => {
      const groupTopics = filtered.filter((topic) => topic.group === group);
      if (!groupTopics.length) return null;
      const inGroup = guideProgress(topics.filter((topic) => topic.group === group && tourKeys.includes(topic.path)).map((topic) => topic.path), done, blocked);
      return <section className={styles.group} key={group} aria-label={t(`groups.${group}`)}>
        <h2>{t(`groups.${group}`)}{inGroup.total > 0 && <span className={styles.count}>{inGroup.complete ? 'Complete' : `${inGroup.finished} of ${inGroup.total}`}</span>}</h2>
        <div className={styles.topics}>
          {groupTopics.map((topic) => (
            <details className={styles.topic} key={topic.key}>
              <summary><span><strong>{t(`nav.${topic.titleKey}`)}</strong><small>{topic.summary}</small></span>{(done.includes(topic.path) || updated.includes(topic.path)) && <span className={styles.count}>{done.includes(topic.path) ? 'Done' : 'Updated'}</span>}</summary>
              <ol>{topic.steps.map((step, index) => <li key={`${topic.key}-${index}`}>{step}</li>)}</ol>
              {topic.warning && <p className={styles.warning}><strong>{copy.important}</strong> {topic.warning}</p>}
              {isClosed(topic.path) && <p className={styles.gate} role="note">{testing ? DEMO_COPY.closedForOthers : DEMO_COPY.closed}</p>}
              <div className={styles.actions}>
                <Link to={topic.path}>{copy.openSection}</Link>
                <Button variant="outline" type="button" className={styles.disabledAction} disabled={!canLaunch || liveSosPending || blocked.includes(topic.path)} onClick={() => startDemo(topic.path)}>{copy.showDemo}</Button>
              </div>
            </details>
          ))}
        </div>
      </section>;
    })}
    {demoError && <Notice tone="error">{demoError}</Notice>}
    {activeTour && canLaunch && !liveSosPending && <DemoHost onSection={record} app="admin" userId={user?.id ?? 'unknown'} tour={activeTour} scopes={demoScopes} name={user?.name ?? 'Demo Administrator'} isSuperadmin={Boolean(user?.is_superadmin)} closed={blocked} onExit={() => setActiveTour(null)} onFail={setDemoError}
      emergency={liveSosPending || sosQueueUnverified ? {
        label: liveSosPending ? `Open live SOS console (${openSosCount})` : 'Open live SOS console',
        alert: liveSosPending ? 'An active live SOS case is waiting. Leave practice to handle the real case.' : sosQueueUnverified ? 'The live SOS queue could not be verified. Leave practice to check the real safety queue.' : undefined,
        open: () => navigate('/care/sos'),
      } : undefined} />}
  </section>;
}
