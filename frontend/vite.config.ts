import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Guard against the dev server being started from the monorepo root instead of
// this folder. Vite infers its root from the working directory, and the repo
// root has no index.html, so `/` would answer "404 Not Found". Only trust the
// working directory when it actually contains an index.html; otherwise pin the
// root to the folder that holds this config and the real index.html.
const cwdIsAppRoot = existsSync(path.join(process.cwd(), 'index.html'));

export default defineConfig({
  root: cwdIsAppRoot ? process.cwd() : __dirname,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:4000',
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
});
