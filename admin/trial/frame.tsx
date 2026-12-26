import { seal } from './sealed';
import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@shared/lib/queries/queryClient';
import { authStore } from '../src/features/admin/auth/authStore';
import { Component as AdminApp } from '../src/features/admin/AdminApp';
import { ADMIN_NAV } from '../src/features/admin/nav';
import '@shared/lib/i18n';
import '@shared/design/tokens.css';
import '@shared/design/fonts.css';
import '@shared/design/global.css';
import '@shared/design/motion.css';

const errors: string[] = [];
function report(): void {
  const text = document.getElementById('root')?.textContent ?? '';
  // The host's origin is opaque to us by design; the report holds no secrets.
  window.parent.postMessage({ source: 'practice-trial', seal, screen: /DEMO/i.test(text), errors: errors.slice(0, 5) }, '*');
}
window.addEventListener('error', (event) => { errors.push(event.message); report(); });
window.addEventListener('unhandledrejection', (event) => { errors.push(String(event.reason)); report(); });

class Catch extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { errors.push(error.message); report(); }
  render() { return this.state.failed ? <p>The screen did not load.</p> : this.props.children; }
}

try {
  authStore.setSession({
    access_token: 'DEMO.ADMIN.ACCESS.TOKEN', csrf_token: 'DEMO-CSRF',
    user: {
      id: 'DEMO-ADMIN-001', name: 'Demo User', email: 'demo.admin@example.invalid',
      scopes: [...new Set(ADMIN_NAV.flatMap((item) => item.scopes))], is_superadmin: true,
    },
  });
  window.history.replaceState({}, '', '/care/clients');
  createRoot(document.getElementById('root')!).render(
    <Catch><HelmetProvider><QueryClientProvider client={createQueryClient()}><BrowserRouter>
      <Routes><Route path="/*" element={<AdminApp />} /></Routes>
    </BrowserRouter></QueryClientProvider></HelmetProvider></Catch>,
  );
} catch (error) {
  errors.push(String(error));
}
for (const wait of [500, 2000, 5000]) window.setTimeout(report, wait);
