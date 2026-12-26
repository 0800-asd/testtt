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

const INDEX_URL = new URL('./index.html', self.location.href).href;
const ROOT_URL = new URL('./', self.location.href).href;

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegación: red primero (para recibir actualizaciones de Vercel al instante) con
  // tiempo máximo de 2,5 s; si falla o no hay red, se usa la copia en caché (offline).
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const fallback = (await cache.match(request, { ignoreSearch: true }))
        || (await cache.match(INDEX_URL, { ignoreSearch: true }))
        || (await cache.match(ROOT_URL, { ignoreSearch: true }));
      try {
        const response = await Promise.race([
          fetch(request),
          new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500)),
        ]);
        if (response && response.ok) {
          cache.put(request, response.clone());
          if (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) {
            cache.put(INDEX_URL, response.clone());
          }
          return response;
        }
        if (fallback) return fallback;
        return response;
      } catch (err) {
        if (fallback) return fallback;
        throw err;
      }
    })());
    return;
  }

  // Recursos locales: caché primero (los assets llevan hash) y se guarda lo nuevo.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  })());
});
`;

fs.writeFileSync(path.join(dist, 'sw.js'), sw);
console.log(`sw.js generado (${cacheName}, ${assets.length} recursos)`);
