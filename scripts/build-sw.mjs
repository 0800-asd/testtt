// Genera dist/sw.js con la lista exacta de recursos del build para que la PWA
// funcione sin conexión una vez instalada en la pantalla de inicio.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

function walk(dir, base = dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walk(full, base));
    } else if (entry.isFile()) {
      result.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return result;
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('No existe dist/index.html. Ejecuta antes vite build.');
  process.exit(1);
}

const files = walk(dist)
  .filter((file) => file !== 'sw.js')
  .sort();
const signature = files
  .map((file) => `${file}:${fs.statSync(path.join(dist, file)).size}`)
  .join('\n');
const hash = crypto.createHash('sha256').update(signature).digest('hex').slice(0, 10);
const cacheName = `coinwallet-pwa-${hash}`;
const assets = Array.from(new Set(['./', './index.html', ...files.map((file) => `./${file}`)]));

const sw = `// Generado automáticamente por scripts/build-sw.mjs
const CACHE = ${JSON.stringify(cacheName)};
const ASSETS = ${JSON.stringify(assets, null, 2)};

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.allSettled(ASSETS.map((asset) => cache.add(asset))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) {
      // Revalida en segundo plano, pero responde siempre desde caché (offline-first).
      fetch(request).then((response) => {
        if (response && response.ok) return cache.put(request, response.clone());
        return undefined;
      }).catch(() => undefined);
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        cache.put(request, response.clone());
      }
      return response;
    } catch (err) {
      if (request.mode === 'navigate') {
        const fallback = await cache.match(new URL('./index.html', self.registration.scope).href, { ignoreSearch: true });
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
`;

fs.writeFileSync(path.join(dist, 'sw.js'), sw);
console.log(`sw.js generado (${cacheName}, ${assets.length} recursos)`);
