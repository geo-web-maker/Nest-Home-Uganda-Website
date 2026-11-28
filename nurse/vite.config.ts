import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { manifest } from './src/pwa/manifest';

/** Writes dist/_headers so connect-src also allows the API origin chosen at build time. */
function headersPlugin(apiUrl: string, mailStorageUrl: string): Plugin {
  return {
    name: 'nurse-headers',
    apply: 'build',
    closeBundle() {
      let origin = '';
      try { origin = apiUrl ? new URL(apiUrl).origin : ''; } catch { /* ignore a bad value */ }
      let storageOrigin = '';
      try {
        const storage = mailStorageUrl ? new URL(mailStorageUrl) : null;
        if (storage?.protocol === 'https:') storageOrigin = storage.origin;
      } catch { /* A missing or invalid value leaves uploads blocked by CSP. */ }
      if (!storageOrigin) console.warn('[nurse-headers] VITE_MAIL_STORAGE_URL is missing or not https: mail attachment uploads will be blocked by the CSP.');
      const connect = ["'self'", origin, storageOrigin, 'https://api.cloudinary.com'].filter(Boolean).join(' ');
      const csp = `default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; connect-src ${connect}; frame-ancestors 'none'`;
      writeFileSync('dist/_headers', `/*\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n`);
    },
  };
}

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };
// Version shown in the app: APP_VERSION (stamped by the release workflows from the tag), else version.json
// (written by web-bundle-release after every web update, so Cloudflare builds pick it up), else package.json.
const SEMVER = /^\d+\.\d+\.\d+$/;
function readVersionFile(): string | undefined {
  try {
    const v = (JSON.parse(readFileSync('./version.json', 'utf8')) as { version?: string }).version;
    return v && SEMVER.test(v) ? v : undefined;
  } catch {
    return undefined;
  }
}
const appVersion = SEMVER.test(process.env.APP_VERSION ?? '') ? (process.env.APP_VERSION as string) : (readVersionFile() ?? pkg.version);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
  plugins: [
    headersPlugin(env.VITE_API_URL ?? '', env.VITE_MAIL_STORAGE_URL ?? ''),
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon-180.png', 'icons/icon.svg'],
      manifest,
      // The API is same-origin (/api/* is proxied by worker/index.js), so opening an attachment or a PDF in a tab is a
      // navigation to /api/... and must reach the Worker, never be answered with the app shell.
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/assets\//, /^\/sw\.js$/, /^\/manifest\.webmanifest$/],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
  define: { __BUNDLE_VERSION__: JSON.stringify(appVersion) },
  server: { host: '0.0.0.0' },
};
});
