/** Builds the sealed-frame trial into admin/dist. The normal app build does not use this file. */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at('.'),
  publicDir: at('./public'),
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@shared\//, replacement: at('../src/_shared/') },
      { find: /^@\//, replacement: at('../src/') },
      { find: /^\/fonts\//, replacement: at('../public/fonts/') },
      { find: 'virtual:pwa-register/react', replacement: at('./pwa-stub.ts') },
    ],
  },
  define: { __BUILD_ID__: JSON.stringify('trial'), __BUNDLE_VERSION__: JSON.stringify('0.0.0') },
  build: {
    outDir: at('../dist'),
    emptyOutDir: true,
    cssCodeSplit: false,
    // A sealed frame may not fetch fonts, so every asset goes inside the two files.
    assetsInlineLimit: 10_000_000,
    rollupOptions: {
      input: at('./frame.tsx'),
      // One classic script: module scripts need cross-origin permission inside a sealed frame.
      output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'frame.js', assetFileNames: 'frame[extname]' },
    },
  },
});
