import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { APP_NAME } from './src/config.js';

export default defineConfig({
  // Relativ, damit die Seite unter rphki.github.io/demo-llm/ und lokal gleich läuft.
  base: './',
  plugins: [preact(), { name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', APP_NAME) }],
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 8000 },
  test: { include: ['tests/unit/**/*.test.js'] },
});
