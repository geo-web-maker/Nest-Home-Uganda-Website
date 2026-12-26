/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useEffect, useState } from 'react';
import { DemoHost } from './DemoHost';
import { FREE_ROAM } from './protocol';
import './test-link.css';

type Tour = { key: string; label?: string; group?: string; scopes?: readonly string[] };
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
  const groups = [...new Set(tours.map((item) => item.group ?? 'Sections'))];
  const label = (item: Tour) => {
    if (item.label) return item.label;
    const words = item.key.replace(/^\//, '').replace(/[-/]/g, ' ') || 'home';
    return words.charAt(0).toUpperCase() + words.slice(1);
  };

  return (
    <main className="test-link">
      <h1>Practice test</h1>
      {message ? <p className="test-link__message" role="status">{message}</p> : null}
      {expires ? (
        <>
          <p className="test-link__note">Choose a section. It uses made-up data only. This link works until {new Date(expires * 1000).toLocaleTimeString()}.</p>
          <h2>Explore</h2>
          <ul className="test-link__grid">
            <li><button type="button" onClick={() => { setMessage(''); setTour(FREE_ROAM); }}>Explore freely</button></li>
          </ul>
          {groups.map((group) => (
            <section key={group}>
              <h2>{group}</h2>
              <ul className="test-link__grid">
                {tours.filter((item) => (item.group ?? 'Sections') === group).map((item) => (
                  <li key={item.key}>
                    <button type="button" onClick={() => { setMessage(''); setTour(item.key); }}>{label(item)}</button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      ) : null}
      {tour ? <DemoHost app={app} userId="test-link" tour={tour} scopes={scopes} name="Practice Tester" isSuperadmin={app === 'admin'} onExit={() => setTour(null)} onFail={() => setMessage('The practice could not start. Check your connection, then choose the section again.')} /> : null}
    </main>
  );
}
