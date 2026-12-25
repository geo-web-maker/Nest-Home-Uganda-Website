import { isDemo } from './shared/guide/isDemo';

async function boot(): Promise<void> {
  if (!isDemo()) {
    await import('./main');
    return;
  }
  const [{ installGuards }, { adminDemoFetch }] = await Promise.all([
    import('../../shared/guide/lockdown'), import('./demo/server'),
  ]);
  installGuards(window, adminDemoFetch);
  await import('./demo/main');
}

void boot().catch(() => {
  document.getElementById('root')!.textContent = 'The demo could not start. You are still on live records.';
  window.parent.postMessage({ source: 'nest-demo', type: 'failed', reason: 'Demo boot failed.' }, window.location.origin);
});
