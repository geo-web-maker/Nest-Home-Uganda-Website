/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useEffect, useState } from 'react';
import { DemoHost } from './DemoHost';

type Tour = { key: string; scopes?: readonly string[] };
type Props = { app: 'admin' | 'nurse'; tours: readonly Tour[]; verify: (token: string) => Promise<{ app: string; expires_at: number }> };

/** What a temporary test link opens: the sealed practice frame only. Nothing here counts towards sign-off. */
export function TestLinkPage({ app, tours, verify }: Props) {
  const [expires, setExpires] = useState(0);
  const [message, setMessage] = useState('Checking the link…');
  const [tour, setTour] = useState<string | null>(null);

  useEffect(() => {
    verify(window.location.hash.slice(1)).then((result) => {
      if (result.app !== app) throw new Error('wrong app');
      setExpires(result.expires_at);
      setMessage('');
    }).catch(() => setMessage('This test link could not be opened. It may have expired.'));
  }, [app, verify]);

  useEffect(() => {
    if (!expires) return undefined;
    const timer = window.setTimeout(() => {
      setTour(null);
      setExpires(0);
      setMessage('This test link has expired.');
    }, Math.max(0, expires * 1000 - Date.now()));
    return () => window.clearTimeout(timer);
  }, [expires]);

  const scopes = [...new Set(tours.flatMap((item) => item.scopes ?? []))];
  return (
    <main style={{ padding: '1rem' }}>
      <h1>Practice test</h1>
      {message ? <p role="status">{message}</p> : null}
      {expires ? (
        <>
          <p>Made-up data only. This link works until {new Date(expires * 1000).toLocaleTimeString()}.</p>
          <ul>
            {tours.map((item) => (
              <li key={item.key}>
                <button type="button" style={{ minHeight: 44 }} onClick={() => { setMessage(''); setTour(item.key); }}>
                  {item.key.replace(/^\//, '').replace(/[-/]/g, ' ') || 'home'}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {tour ? <DemoHost app={app} userId="test-link" tour={tour} scopes={scopes} name="Practice Tester" isSuperadmin={app === 'admin'} onExit={() => setTour(null)} onFail={setMessage} /> : null}
    </main>
  );
}
