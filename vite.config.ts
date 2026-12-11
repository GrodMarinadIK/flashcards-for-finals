import { svelte } from '@sveltejs/vite-plugin-svelte';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// "/<repo>/" on GitHub project pages, "/" locally and on custom domains.
const base = `/${process.env.BASE_PATH ?? ''}/`.replace(/\/{2,}/g, '/');

/** Reload the dev page when build-content.ts writes a new manifest. */
const reloadOnContent = (): Plugin => ({
  name: 'reload-on-content',
  configureServer(server) {
    const manifest = resolve('public/data/manifest.json');
    server.watcher.add(manifest);
    const reload = (path: string) => {
      if (resolve(path) === manifest) server.ws.send({ type: 'full-reload' });
    };
    server.watcher.on('change', reload).on('add', reload);
  },
});

export default defineConfig({
  base,
  plugins: [
    svelte(),
    reloadOnContent(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Flashcards: Physics & Kazakh',
        short_name: 'Flashcards',
        description: 'Flashcards with spaced repetition',
        theme_color: '#3b5bdb',
        background_color: '#f4f5f7',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Everything is precached, decks included, so the app works offline.
        globPatterns: ['**/*.{js,css,html,json,svg,png,woff2}'],
        // Font subsets this app never needs.
        globIgnores: ['**/noto-sans-{devanagari,greek,greek-ext,vietnamese}-*'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        ignoreURLParametersMatching: [/^v$/],
      },
    }),
  ],
});
