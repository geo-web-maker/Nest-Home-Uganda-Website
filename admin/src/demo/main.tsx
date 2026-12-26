import { StrictMode, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { QueryClientProvider } from '@tanstack/react-query';
import { FREE_ROAM, readHostMessage } from '../../../shared/guide/protocol';
import { hasOpenDialog } from '../../../shared/guide/dialogOpen';
import { createQueryClient } from '@shared/lib/queries/queryClient';
import { DemoNotice } from './DemoNotice';
import { authStore } from '../features/admin/auth/authStore';
import { LegacyAdminRedirect } from '../routing/LegacyAdminRedirect';
import { Component as AdminApp } from '../features/admin/AdminApp';
import { ADMIN_TOURS } from '../guide/tours';
import { visibleNav } from '../features/admin/nav';
import { GuideTourRunner } from '../shared/guide/TourRunner';
import type { FrameMessage, HostMessage } from '../../../shared/guide/protocol';
import '@shared/lib/i18n';
import '@shared/design/tokens.css';
import '@shared/design/fonts.css';
import '@shared/design/global.css';
import '@shared/design/motion.css';

const session = Array.from(crypto.getRandomValues(new Uint8Array(24)), (value) => value.toString(16).padStart(2, '0')).join('');
const frameMessage = (type: FrameMessage['type'], reason?: string, section?: FrameMessage['section']) => {
  window.parent.postMessage({ source: 'nest-demo', session, type, reason, section }, window.location.origin);
};
const queryClient = createQueryClient({ defaultOptions: { queries: { networkMode: 'offlineFirst', gcTime: 60_000 }, mutations: { networkMode: 'always' } } });


function DemoAdminRoot({ command }: { command: HostMessage }) {
  const onFinish = useCallback((result: 'complete' | 'stopped') => frameMessage('tour-ended', result), []);
  const allowed = visibleNav({ scopes: command.scopes, is_superadmin: Boolean(command.isSuperadmin) });
  const tourPaths = new Set(allowed.map((item) => item.path));
  const permittedTours = ADMIN_TOURS.filter((tour) => tourPaths.has(tour.path));
  return <>
    <Routes><Route path="admin/*" element={<LegacyAdminRedirect />} /><Route path="/*" element={<AdminApp />} /></Routes>
    {command.tour !== FREE_ROAM && <GuideTourRunner tours={permittedTours} initialTour={command.tour} scopes={command.scopes} isSuperadmin={Boolean(command.isSuperadmin)} closed={command.closed} onFinish={onFinish} onSection={(section) => frameMessage('section-done', undefined, section)} />}
  </>;
}

async function start(): Promise<void> {
  if (window.parent === window || window.name !== 'nest-demo') throw new Error('Demo host frame was not recognised.');
  window.addEventListener('message', async (event) => {
    const command = readHostMessage(event, window.parent, window.location.origin, session);
    if (!command) return;
    try {
      authStore.setSession({
        access_token: 'DEMO.ADMIN.ACCESS.TOKEN', csrf_token: 'DEMO-CSRF',
        user: { id: 'DEMO-ADMIN-001', name: `Demo ${command.name}`.slice(0, 100), email: 'demo.admin@example.invalid', scopes: command.scopes, is_superadmin: Boolean(command.isSuperadmin) },
      });
      queryClient.clear();
      createRoot(document.getElementById('root')!).render(
        <StrictMode><HelmetProvider><QueryClientProvider client={queryClient}><MemoryRouter><DemoAdminRoot command={command} /><DemoNotice /></MemoryRouter></QueryClientProvider></HelmetProvider></StrictMode>,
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
