import { useMemo, useState } from 'react';
import { DemoHost } from '../shared/guide/DemoHost';
import { useDemoAccess } from '../shared/guide/useDemoAccess';
import { apiRequest } from '../lib/api/client';
import { DEMO_COPY as HOST_COPY } from '../shared/guide/copy';
import { confirmDemoSwitch } from '../shared/guide/confirmSwitch';
import { guideProgress } from '../shared/guide/progress';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card';
import { ConfirmSheet } from '../ui/ConfirmSheet';
import { PillButton } from '../ui/PillButton';
import { ButtonRow } from '../ui/ButtonRow';
import { NURSE_GUIDE_COPY as copy } from './copy';
import { visibleNurseGuideTopics } from './topics';
import './guide.css';

const guideApi = {
  get: (path: string) => apiRequest(path),
  post: (path: string, body: unknown) => apiRequest(path, { method: 'POST', body: JSON.stringify(body) }),
};


export function GuideScreen({ scopes, sosEnabled = false, name = 'Demo Nurse', userId = 'unknown' }: { scopes: readonly string[]; sosEnabled?: boolean; name?: string; userId?: string }) {
  const [query, setQuery] = useState('');
  const [activeTour, setActiveTour] = useState<string | null>(null);
  const [demoError, setDemoError] = useState('');
  const [answer, setAnswer] = useState<{ message: string; resolve: (ok: boolean) => void } | null>(null);
  const { canLaunch, testing, record, recordError, isClosed, blocked, done, updated, progressError } = useDemoAccess(guideApi, 'nurse');
  const topics = useMemo(() => visibleNurseGuideTopics(scopes), [scopes]);
  const overall = guideProgress(topics.map((topic) => topic.key), done, blocked);
  const nextTopic = topics.find((topic) => topic.key === overall.next);
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = topics.filter((topic) => `${topic.title} ${topic.summary} ${topic.group}`.toLocaleLowerCase().includes(normalized));
  const groups = [...new Set(filtered.map((topic) => topic.group))];
  const startDemo = (tour: string) => {
    void confirmDemoSwitch(() => setActiveTour(tour), (message) => new Promise<boolean>((resolve) => setAnswer({ message, resolve })));
  };
  const reply = (ok: boolean) => { answer?.resolve(ok); setAnswer(null); };

  return <section className="nurse-guide" aria-labelledby="nurse-guide-title">
    <header className="nurse-guide__header">
      <p className="nurse-guide__eyebrow">{copy.eyebrow}</p>
      <h1 id="nurse-guide-title">{copy.title}</h1>
      <p>{copy.intro}</p>
    </header>
    <Card className="nurse-guide__tour-note">
      <h2>{copy.tourTitle}</h2>
      <p>{copy.tourNotice}</p>
      <ButtonRow flush>
        <PillButton type="button" tone="ghost" size="full" showArrow={false} disabled={!canLaunch || topics.every((topic) => blocked.includes(topic.key))} onClick={() => startDemo('all')}>{copy.fullTour}</PillButton>
      </ButtonRow>
      {!canLaunch && <p className="nurse-guide__gate" role="note">{HOST_COPY.notAvailable}</p>}
      {recordError && <p role="alert">{recordError}</p>}
      {overall.total > 0 && <div className="nurse-guide__progress">
        <p>{overall.complete ? `All ${overall.total} sections done.` : `${overall.finished} of ${overall.total} sections done`}</p>
        <progress aria-label="Practice progress" max={overall.total} value={overall.finished} />
        {nextTopic && <ButtonRow flush>
          <PillButton type="button" size="full" showArrow={false} disabled={!canLaunch} onClick={() => startDemo(nextTopic.key)}>{`${overall.finished ? 'Continue' : 'Start'}: ${nextTopic.title}`}</PillButton>
        </ButtonRow>}
      </div>}
      {progressError && <p role="alert">{progressError}</p>}
    </Card>
    <label className="nurse-guide__search">
      <span>{copy.searchLabel}</span>
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.searchPlaceholder} />
    </label>
    {filtered.length === 0 ? <p role="status">{copy.noResults}</p> : groups.map((group) => {
      const inGroup = guideProgress(topics.filter((topic) => topic.group === group).map((topic) => topic.key), done, blocked);
      return <section className="nurse-guide__group" key={group} aria-label={group}>
        <h2>{group}<span className="nurse-guide__count">{inGroup.complete ? 'Complete' : `${inGroup.finished} of ${inGroup.total}`}</span></h2>
        <div className="nurse-guide__topics">
          {filtered.filter((topic) => topic.group === group).map((topic) => (
            <details className="nurse-guide__topic" key={topic.key}>
              <summary><span><strong>{topic.title}</strong><small>{topic.summary}</small></span>{(done.includes(topic.key) || updated.includes(topic.key)) && <span className="nurse-guide__count">{done.includes(topic.key) ? 'Done' : 'Updated'}</span>}</summary>
              <ol>{topic.steps.map((step, index) => <li key={`${topic.key}-${index}`}>{step}</li>)}</ol>
              {topic.tip && <p className="nurse-guide__tip"><strong>{copy.tip}</strong> {topic.tip}</p>}
              {isClosed(topic.key) && <p className="nurse-guide__gate" role="note">{testing ? HOST_COPY.closedForOthers : HOST_COPY.closed}</p>}
              <div className="nurse-guide__actions">
                <Link className="nurse-guide__open" to={topic.path}>{copy.openSection}</Link>
                <PillButton type="button" tone="ghost" size="sm" showArrow={false} disabled={!canLaunch || blocked.includes(topic.key)} onClick={() => startDemo(topic.key)}>{copy.showDemo}</PillButton>
              </div>
            </details>
          ))}
        </div>
      </section>;
    })}
    {demoError && <p role="alert">{demoError}</p>}
    {answer && <ConfirmSheet title={copy.confirmTitle} message={answer.message} confirmLabel={copy.confirmStart} onConfirm={() => reply(true)} onCancel={() => reply(false)} />}
    {activeTour && canLaunch && <DemoHost onSection={record} app="nurse" userId={userId} tour={activeTour} scopes={scopes} name={name} closed={blocked} onExit={() => setActiveTour(null)} onFail={setDemoError}
      emergency={sosEnabled ? { label: 'Real emergency', alert: 'Practice is not an emergency channel. Exit to use the live SOS confirmation.', open: () => window.dispatchEvent(new CustomEvent('nest:open-sos')) } : undefined} />}
  </section>;
}

export { visibleNurseGuideTopics } from './topics';
