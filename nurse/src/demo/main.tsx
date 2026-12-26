import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FREE_ROAM, readHostMessage, type FrameMessage } from '../../../shared/guide/protocol';
import { hasOpenDialog } from '../../../shared/guide/dialogOpen';
import { seedNurseDemoData } from './server';
import './styles.css';

const session = Array.from(crypto.getRandomValues(new Uint8Array(24)), (value) => value.toString(16).padStart(2, '0')).join('');
const frameMessage = (type: FrameMessage['type'], reason?: string, section?: FrameMessage['section']) => {
  window.parent.postMessage({ source: 'nest-demo', session, type, reason, section }, window.location.origin);
};

function DemoNotice() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    const onDisabled = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setMessage(detail || 'Disabled in practice.');
      const timer = window.setTimeout(() => setMessage(''), 4_000);
      return () => window.clearTimeout(timer);
    };
    window.addEventListener('nest-demo:disabled', onDisabled);
    return () => window.removeEventListener('nest-demo:disabled', onDisabled);
  }, []);
  return <div className="nest-demo-notice" role="status" aria-live="polite">{message}</div>;
}

async function start(): Promise<void> {
  if (!window.parent || window.parent === window || window.name !== 'nest-demo') throw new Error('Demo host frame was not recognised.');
  window.addEventListener('message', async (event) => {
    const command = readHostMessage(event, window.parent, window.location.origin, session);
    if (!command) return;
    try {
      const userName = command.name.trim().slice(0, 100) || 'Demo Nurse';
      const claims = { sub: 'DEMO-NURSE-001', name: userName, scopes: command.scopes, exp: Math.floor(Date.now() / 1000) + 3600 };
      const encode = (value: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(value)))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      sessionStorage.setItem('nurse_access_token', `eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0.${encode(claims)}.demo`);
      sessionStorage.setItem('nurse_csrf_token', 'DEMO-CSRF');
      localStorage.setItem('nest.nurse.cache-user-id', 'DEMO-NURSE-001');
      await seedNurseDemoData();
      const [{ App }, { ClientErrorBoundary }] = await Promise.all([
        import('../app/App'), import('../components/ClientErrorBoundary'), import('../styles.css'), import('../features/careforms/careforms.css'),
      ]);
      createRoot(document.getElementById('root')!).render(
        <StrictMode><ClientErrorBoundary><><App demoTour={command.tour === FREE_ROAM ? undefined : { tour: command.tour, scopes: command.scopes, closed: command.closed, onFinish: (result) => frameMessage('tour-ended', result), onSection: (section) => frameMessage('section-done', undefined, section) }} /><DemoNotice /></></ClientErrorBoundary></StrictMode>,
      );
      // Not requestAnimationFrame: a browser may pause it while the frame is still hidden.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      frameMessage('tour-started');
    } catch (error) {
      console.error('[practice] The tour could not start.', error);
      frameMessage('failed', String(error).slice(0, 300));
    }
  });
  frameMessage('ready');
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || hasOpenDialog(document)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    frameMessage('exit-requested');
  }, true);
}

void start().catch((error: unknown) => {
  console.error('[practice] The frame could not start.', error);
  frameMessage('failed', String(error).slice(0, 300));
});
