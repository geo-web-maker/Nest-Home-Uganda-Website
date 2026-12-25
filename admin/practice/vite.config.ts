/**
 * Builds the practice frame as practice.html, practice.js and practice.css beside the app in dist/.
 * The main build runs this (see practiceBundlePlugin in ../vite.config.ts).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

function htmlPlugin(): Plugin {
  return {
    name: 'practice-html',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'practice.html', source: readFileSync(at('./practice.html'), 'utf8') });
    },
  };
}

export default defineConfig({
  root: at('.'),
  envDir: at('..'),
  publicDir: false,
  plugins: [react(), htmlPlugin()],
  resolve: {
    alias: [
      { find: /^@shared\//, replacement: at('../src/_shared/') },
      { find: /^@\//, replacement: at('../src/') },
      { find: /^\/fonts\//, replacement: at('../public/fonts/') },
      { find: 'virtual:pwa-register/react', replacement: at('./pwa-stub.ts') },
    ],
  },
  build: {
    outDir: at('../dist'),
    emptyOutDir: false,
    cssCodeSplit: false,
    // A sealed frame may not fetch fonts across origins, so assets go inside the two files.
    assetsInlineLimit: 10_000_000,
    chunkSizeWarningLimit: 3_000,
    rollupOptions: {
      input: at('./main.ts'),
      // One classic script: module scripts need cross-origin permission inside a sealed frame.
      output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'practice.js', assetFileNames: 'practice[extname]' },
    },
  },
});
