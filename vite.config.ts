/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const PUBLIC_DIR = fileURLToPath(new URL('./public', import.meta.url));

/**
 * Generates a self-contained offline Service Worker (dist/sw.js) containing the exact
 * content-hashed list of emitted assets so the full app works 100% offline on GitHub Pages.
 */
function offlineServiceWorkerPlugin(base: string): Plugin {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return {
    name: 'dacty-offline-sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const staticAssets = [
        'index.html',
        'manifest.webmanifest',
        'icon.svg',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable-512.png',
      ];
      const bundleFiles = Object.keys(bundle)
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const allFiles = Array.from(new Set([...staticAssets, ...bundleFiles]));
      const precacheUrls = allFiles.map((f) => `${normalizedBase}${f}`);

      // Hash actual file contents (emitted chunks + public static files) so edits to
      // manifest/icons/index.html always bump CACHE_NAME and trigger a SW update.
      const hasher = createHash('sha256');
      for (const file of allFiles) {
        hasher.update(file);
        const emitted = bundle[file];
        if (emitted) {
          hasher.update(emitted.type === 'chunk' ? emitted.code : emitted.source);
        } else {
          const pubPath = join(PUBLIC_DIR, file);
          if (existsSync(pubPath)) hasher.update(readFileSync(pubPath));
        }
      }
      const cacheName = `dacty-${hasher.digest('hex').slice(0, 12)}`;
      const indexUrl = `${normalizedBase}index.html`;

      const swSource = `// Auto-generated at build time by dacty-offline-sw
const CACHE_NAME = ${JSON.stringify(cacheName)};
const BASE_PATH = ${JSON.stringify(normalizedBase)};
const INDEX_URL = ${JSON.stringify(indexUrl)};
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  // Do NOT call skipWaiting() here: keep active tabs on their matching lazy chunk cache
  // until the user confirms an update or all tabs close.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function isSpaNavigation(url) {
  if (!url.pathname.startsWith(BASE_PATH)) return false;
  if (url.pathname === INDEX_URL) return true;
  // Direct visits to static files (e.g. icon.svg, manifest.webmanifest) are not SPA routes
  return !/\\.[a-z0-9]+$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // SPA navigation routes: fetch INDEX_URL (200 OK even for deep routes on GitHub Pages),
  // update cache only for valid text/html responses, and fall back to cache on !ok or offline.
  if (request.mode === 'navigate' && isSpaNavigation(url)) {
    event.respondWith(
      fetch(INDEX_URL, { cache: 'no-cache' })
        .then(async (res) => {
          const ct = res.headers.get('content-type') || '';
          if (res.ok && res.type === 'basic' && ct.includes('text/html')) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(INDEX_URL, copy)));
            return res;
          }
          return (await caches.match(INDEX_URL, { ignoreVary: true })) || res;
        })
        .catch(async () => (await caches.match(INDEX_URL, { ignoreVary: true })) || Response.error()),
    );
    return;
  }

  // Same-origin static/hashed assets: cache-first with network fallback.
  // ignoreVary ensures <script crossorigin> / <link crossorigin> requests always hit precached entries.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(request, copy)));
          }
          return res;
        }),
    ),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: swSource });
    },
  };
}

export default defineConfig(({ mode }) => {
  // GitHub Pages serves the app from /Dacty/
  const base = mode === 'production' ? '/Dacty/' : '/';
  return {
    base,
    plugins: [react(), tailwindcss(), offlineServiceWorkerPlugin(base)],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/src/texts/') && id.endsWith('.json')) {
              return 'corpus';
            }
            if (!id.includes('node_modules')) return undefined;
            if (/node_modules\/(react|react-dom|scheduler|react-router)\//.test(id)) return 'react';
            if (id.includes('node_modules/framer-motion/')) return 'motion';
            if (/node_modules\/(dexie|zod|zustand)\//.test(id)) return 'data';
            return undefined;
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['src/test/setup.ts'],
      css: false,
      exclude: ['**/node_modules/**', '**/.worktrees/**', '**/e2e/**'],
    },
  };
});
