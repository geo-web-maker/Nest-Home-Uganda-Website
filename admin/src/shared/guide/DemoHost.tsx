/* GENERATED from shared/guide. Edit there, then run: node scripts/sync-guide.mjs */
import { useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { READY_TIMEOUT_MS, readFrameMessage, type HostMessage } from './protocol';
import { DEMO_COPY as copy } from './copy';
import './demo-host.css';
import type { DemoSection } from './sections';

type Props = {
  tour: string;
  scopes: readonly string[];
  app: 'nurse' | 'admin';
  userId: string;
  name?: string;
  isSuperadmin?: boolean;
  closed?: readonly string[];
  onExit: () => void;
  onFail: (message: string) => void;
  onComplete?: () => void;
  onSection?: (section: DemoSection) => void;
  emergency?: { label: string; open: () => void; alert?: string };
};

async function clearDemoDatabases(): Promise<void> {
  const factory = window.indexedDB;
  if (!factory) return;
  const names = new Set([
    'nest-demo-nest-home-care-nurse',
    'nest-demo-nest-admin-cache',
    'nest-demo-nest-admin-saved-copies',
    'nest-demo-nest-admin-writes',
  ]);
  try {
    const rows = await factory.databases?.();
    rows?.forEach((row) => { if (row.name?.startsWith('nest-demo-')) names.add(row.name); });
  } catch { /* Known demo databases below are still removed. */ }
  await Promise.all([...names].map((name) => new Promise<void>((resolve) => {
    const request = factory.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  })));
}

export function DemoHost({ tour, scopes, app, userId, name = 'Demo User', isSuperadmin = false, closed = [], onExit, onFail, onComplete, onSection, emergency }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const exitButton = useRef<HTMLButtonElement>(null);
  const failed = useRef(false);
  const readyOnce = useRef(false);
  const exited = useRef(false);
  const session = useRef<string | null>(null);
  const exitRef = useRef<((immediate?: boolean) => void) | null>(null);
  const readyTimer = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [closing, setClosing] = useState(false);
  const latest = useRef({ tour, scopes, app, userId, name, isSuperadmin, closed, onExit, onFail, onComplete, onSection, emergency });
  latest.current = { tour, scopes, app, userId, name, isSuperadmin, closed, onExit, onFail, onComplete, onSection, emergency };

  // The page behind must not scroll, or it shows a second scrollbar beside the practice screen.
  useEffect(() => {
    const root = document.documentElement;
    const before = [root.style.overflow, document.body.style.overflow] as const;
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => { [root.style.overflow, document.body.style.overflow] = before; };
  }, []);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    exitButton.current?.focus();
    const exit = (immediate = false) => {
      if (exited.current) return;
      exited.current = true;
      if (readyTimer.current !== null) window.clearTimeout(readyTimer.current);
      readyTimer.current = null;
      if (immediate) {
        latest.current.onExit();
        window.setTimeout(() => { void clearDemoDatabases(); }, 100);
        return;
      }
      setClosing(true);
      window.setTimeout(() => {
        latest.current.onExit();
        window.setTimeout(() => { void clearDemoDatabases(); }, 100);
      }, 900);
    };
    exitRef.current = exit;
    const fail = (message: string = copy.failed) => {
      if (failed.current) return;
      failed.current = true;
      const stage = readyOnce.current ? 'the frame answered but the tour did not start' : 'no answer from practice.js';
      console.error(`[practice] Failed: ${stage}.`);
      latest.current.onFail(message);
      exit();
    };
    // The service worker does not serve a sealed frame, so a browser needs a connection. The Android app has the files.
    if (!Capacitor.isNativePlatform() && !navigator.onLine) fail(copy.offline);
    else readyTimer.current = window.setTimeout(() => fail(), READY_TIMEOUT_MS);
    const onMessage = (event: MessageEvent) => {
      const peer = frame.current?.contentWindow ?? null;
      if (!readyOnce.current) {
        const message = readFrameMessage(event, peer, null, ['ready']);
        if (!message) return;
        readyOnce.current = true;
        session.current = message.session;
        const payload: HostMessage = {
          source: 'nest-demo',
          type: 'start-tour',
          session: message.session,
          tour: latest.current.tour,
          name: latest.current.name.trim().slice(0, 100) || 'Demo User',
          scopes: [...new Set(latest.current.scopes.filter((scope) => typeof scope === 'string' && scope.length > 0 && scope.length <= 128))],
          isSuperadmin: latest.current.isSuperadmin,
          closed: [...latest.current.closed],
        };
        // "*" because a sandboxed frame has no origin to name. The message holds no secrets.
        peer?.postMessage(payload, '*');
        return;
      }
      const message = readFrameMessage(event, peer, session.current, ['tour-started', 'section-done', 'tour-ended', 'exit-requested', 'failed']);
      if (!message) return;
      if (message.type === 'failed') {
        console.error('[practice] The frame reported:', message.reason);
        fail();
        return;
      }
      if (message.type === 'section-done') {
        if (message.section) latest.current.onSection?.(message.section);
        return;
      }
      if (message.type === 'tour-ended') {
        if (message.reason === 'complete') {
          const key = `nest.guide.progress.${latest.current.app}.${latest.current.userId || 'unknown'}`;
          try {
            const prior = JSON.parse(window.localStorage.getItem(key) || '{"completed":[]}') as { completed?: string[] };
            const completed = new Set(prior.completed ?? []);
            completed.add(latest.current.tour);
            window.localStorage.setItem(key, JSON.stringify({ completed: [...completed], updatedAt: new Date().toISOString() }));
          } catch { /* Tour completion must not prevent a safe exit. */ }
          latest.current.onComplete?.();
        }
        exit();
        return;
      }
      if (message.type === 'exit-requested') { exit(); return; }
      if (message.type === 'tour-started') {
        if (readyTimer.current !== null) window.clearTimeout(readyTimer.current);
        readyTimer.current = null;
        setReady(true);
        // A sealed frame cannot take focus on its own, so the host hands it over.
        frame.current?.focus();
      }
    };
    // Keys pressed inside the frame never reach this window: the frame reports those as exit-requested.
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        exit();
      }
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    let disposed = false;
    let backListener: { remove: () => Promise<void> } | undefined;
    if (Capacitor.isNativePlatform()) {
      void CapacitorApp.addListener('backButton', () => exit())
        .then((listener) => {
          if (disposed) void listener.remove();
          else backListener = listener;
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      if (readyTimer.current !== null) window.clearTimeout(readyTimer.current);
      readyTimer.current = null;
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
      void backListener?.remove();
      if (exitRef.current === exit) exitRef.current = null;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  return <div className={`demo-host${ready ? ' demo-host--ready' : ''}${closing ? ' demo-host--closing' : ''}`} role="dialog" aria-modal="true" aria-label={copy.banner}>
    <div className="demo-host__bar">
      <strong>{copy.banner}</strong>
      <span className="demo-host__disclaimer">{copy.disclaimer}</span>
      {!ready && <span className="demo-host__status" role="status">{copy.starting}</span>}
      {emergency?.alert && <span role="alert">{emergency.alert}</span>}
      {emergency && <button type="button" className="demo-host__sos" onClick={() => { emergency.open(); exitRef.current?.(true); }}>{emergency.label}</button>}
      <button ref={exitButton} type="button" onClick={() => exitRef.current?.()}>{copy.exit}</button>
    </div>
    <iframe
      ref={frame}
      name="nest-demo"
      title={copy.frameTitle}
      // No allow-same-origin: practice cannot reach the signed-in app, its storage or its cookies.
      sandbox="allow-scripts allow-forms"
      src="/practice.html"
      referrerPolicy="no-referrer"
      tabIndex={0}
    />
  </div>;
}
