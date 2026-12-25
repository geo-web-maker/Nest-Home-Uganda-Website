/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useCallback, useEffect, useState } from 'react';
import { DEMO_CAN_LAUNCH } from './releaseGate';
import { demoTarget, type DemoSection } from './sections';

type Status = { released: boolean; can_test: boolean };
type Api = {
  get: (path: string) => Promise<unknown>;
  post: (path: string, body: unknown) => Promise<unknown>;
};

/**
 * Tours open when the build allows it, when every section has been signed off on the server,
 * or for a tester, whose finished sections are recorded. Fails closed if the server cannot be asked.
 */
export function useDemoAccess(api: Api, app: 'nurse' | 'admin') {
  const [status, setStatus] = useState<Status>({ released: false, can_test: false });
  const [recordError, setRecordError] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const next = (await api.get('/auth/guide-status')) as Partial<Status> | null;
        if (active) setStatus({ released: next?.released === true, can_test: next?.can_test === true });
      } catch { /* Stay locked. */ }
    })();
    return () => { active = false; };
  }, [api]);

  const record = useCallback((section: DemoSection) => {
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

  return {
    canLaunch: DEMO_CAN_LAUNCH || status.released || status.can_test,
    testing: status.can_test && !status.released,
    record,
    recordError,
  };
}
