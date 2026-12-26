/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useCallback, useEffect, useState } from 'react';
import { DEMO_CAN_LAUNCH } from './releaseGate';
import { demoTarget, type DemoSection } from './sections';

type Status = { open: boolean; released: boolean; can_test: boolean; closed: string[]; done: string[]; updated: string[] };
type Api = {
  get: (path: string) => Promise<unknown>;
  post: (path: string, body: unknown) => Promise<unknown>;
};

/**
 * Tours open when the server says so, apart from the sections the super administrator has closed.
 * A tester can still run a closed section, and finished sections are recorded. Fails closed if the
 * server cannot be asked.
 */
export function useDemoAccess(api: Api, app: 'nurse' | 'admin') {
  const [status, setStatus] = useState<Status>({ open: false, released: false, can_test: false, closed: [], done: [], updated: [] });
  const [recordError, setRecordError] = useState('');
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const next = (await api.get('/auth/guide-status')) as Partial<Status> | null;
        if (active) {
          setStatus({
            open: next?.open === true,
            released: next?.released === true,
            can_test: next?.can_test === true,
            closed: Array.isArray(next?.closed) ? next.closed : [],
            done: Array.isArray(next?.done) ? next.done : [],
            updated: Array.isArray(next?.updated) ? next.updated : [],
          });
        }
      } catch { /* Stay locked. */ }
    })();
    return () => { active = false; };
  }, [api]);

  const record = useCallback((section: DemoSection) => {
    // A section with a skipped action is not finished.
    if (section.skipped === 0) {
      const id = `${app}|${section.key}`;
      void (async () => {
        try {
          await api.post('/auth/guide-progress', { app, key: section.key, version: section.version });
          setStatus((previous) => ({ ...previous, done: [...new Set([...previous.done, id])], updated: previous.updated.filter((item) => item !== id) }));
          setProgressError('');
        } catch {
          setProgressError('Your progress was not saved. Check the connection and try the section again.');
        }
      })();
    }
    const target = demoTarget(app);
    if (!status.can_test || !target) return;
    void (async () => {
      try {
        await api.post('/auth/guide-runs', { target, app, ...section });
        setRecordError('');
      } catch {
        setRecordError(`The test of "${section.key}" was not saved. Check the connection and app version, then run it again.`);
      }
    })();
  }, [api, app, status.can_test]);

  const mine = (list: string[]) => list
    .filter((section) => section.startsWith(`${app}|`))
    .map((section) => section.slice(app.length + 1));
  const closed = mine(status.closed);

  return {
    canLaunch: DEMO_CAN_LAUNCH || status.open || status.released || status.can_test,
    testing: status.can_test,
    record,
    recordError,
    progressError,
    done: mine(status.done),
    updated: mine(status.updated),
    /** Closed to ordinary users. */
    isClosed: (key: string) => closed.includes(key),
    /** The sections this person may not run. Testers can run everything. */
    blocked: status.can_test ? [] : closed,
  };
}
