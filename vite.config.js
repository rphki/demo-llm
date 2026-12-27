import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { APP_NAME } from './src/config.js';

export default defineConfig(({ mode }) => ({
  // Relativ, damit die Seite unter jeder Adresse gleich läuft, auch in einem Unterordner.
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [{ name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', APP_NAME) }],
  // Die Browsertests laufen ohne das echte Modell, dafür gibt es einen eigenen Bau.
  resolve: { alias: mode === 'e2e' ? [{ find: /.*\/engine\/model\.js$/, replacement: fileURLToPath(new URL('./tests/e2e/model.js', import.meta.url)) }] : [] },
  // Fester Name: Eine schon offene Seite holt den Worker erst beim Laden des Modells. Mit einem Namen je
  // Fassung gäbe es ihn nach einer Veröffentlichung nicht mehr, und das Laden bräche ab.
  worker: { format: 'es', rolldownOptions: { output: { entryFileNames: 'assets/model-worker.js' } } },
  build: { target: 'es2023', chunkSizeWarningLimit: 8000 },
  test: { include: ['tests/unit/**/*.test.js'] },
}));
