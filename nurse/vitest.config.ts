import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// e2e/ holds Playwright specs; Vitest must not try to load them.
export default defineConfig({
  plugins: [react()],
  define: { __BUNDLE_VERSION__: JSON.stringify('0.0.0') },
  resolve: { alias: { 'virtual:pwa-register/react': fileURLToPath(new URL('./src/test-stubs/pwa-register-react.ts', import.meta.url)) } },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test-setup.ts'], exclude: [...configDefaults.exclude, 'e2e/**'] },
});
