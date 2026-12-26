// Generado automáticamente por scripts/build-sw.mjs
const CACHE = "coinwallet-pwa-fdcd298a3a";
const ASSETS = [
  "./",
  "./index.html",
  "./android-chrome-192x192.png",
  "./android-chrome-512x512.png",
  "./apple-touch-icon.png",
  "./assets/css/CsPriceChartApex-d079c1d8.css",
  "./assets/css/index-c5ebd58d.css",
  "./assets/js/CsPriceChartApex-d39c1f71.js",
  "./assets/js/ar-ab8537c7.js",
  "./assets/js/bs-61835a4d.js",
  "./assets/js/cs-899ea5f5.js",
  "./assets/js/de-08ad7632.js",
  "./assets/js/es-b32be9fb.js",
  "./assets/js/fa-4f0d2d2a.js",
  "./assets/js/fil-796d2529.js",
  "./assets/js/fr-7fd066a4.js",
  "./assets/js/he-ab683eb2.js",
  "./assets/js/hr-bb43b6a5.js",
  "./assets/js/hu-3eec5509.js",
  "./assets/js/id-68d91f41.js",
  "./assets/js/index-2b06671c.js",
  "./assets/js/index-97e7bd8d.js",
  "./assets/js/it-53b8db1f.js",
  "./assets/js/ja-0011c75e.js",
  "./assets/js/km-8262fed6.js",
  "./assets/js/ko-e7cafbe2.js",
  "./assets/js/nb-f9a4e8e7.js",
  "./assets/js/nl-8cd17808.js",
  "./assets/js/pl-8b575dba.js",
  "./assets/js/pt-br-53e79286.js",
  "./assets/js/ro-1e565331.js",
  "./assets/js/ru-b7b8148a.js",
  "./assets/js/sr-0f9f27a5.js",
  "./assets/js/sv-909dce71.js",
  "./assets/js/th-3c7505be.js",
  "./assets/js/tr-3c9a7aa4.js",
  "./assets/js/uk-970b2544.js",
  "./assets/js/vi-6e44f5f6.js",
  "./assets/js/zh-cn-105bf4ad.js",
  "./favicon-16x16.png",
  "./favicon-32x32.png",
  "./favicon.ico",
  "./icon-1024.png",
  "./logos/dark/arbitrum.svg",
  "./logos/dark/avalanche.svg",
  "./logos/dark/base.svg",
  "./logos/dark/binance-chain.svg",
  "./logos/dark/binance-smart-chain.svg",
  "./logos/dark/bitcoin-cash.svg",
  "./logos/dark/bitcoin.svg",
  "./logos/dark/cardano.svg",
  "./logos/dark/chainlink.svg",
  "./logos/dark/dash.svg",
  "./logos/dark/dogecoin.svg",
  "./logos/dark/ethereum-classic.svg",
  "./logos/dark/ethereum.svg",
  "./logos/dark/leo-token.svg",
  "./logos/dark/litecoin.svg",
  "./logos/dark/monero.svg",
  "./logos/dark/optimism.svg",
  "./logos/dark/polygon.svg",
  "./logos/dark/solana.svg",
  "./logos/dark/stellar.svg",
  "./logos/dark/tether.svg",
  "./logos/dark/tron.svg",
  "./logos/dark/usd-coin.svg",
  "./logos/dark/xrp.svg",
  "./logos/dark/zcash.svg",
  "./logos/light/arbitrum.svg",
  "./logos/light/avalanche.svg",
  "./logos/light/base.svg",
  "./logos/light/binance-chain.svg",
  "./logos/light/binance-smart-chain.svg",
  "./logos/light/bitcoin-cash.svg",
  "./logos/light/bitcoin.svg",
  "./logos/light/cardano.svg",
  "./logos/light/chainlink.svg",
  "./logos/light/dash.svg",
  "./logos/light/dogecoin.svg",
  "./logos/light/ethereum-classic.svg",
  "./logos/light/ethereum.svg",
  "./logos/light/leo-token.svg",
  "./logos/light/litecoin.svg",
  "./logos/light/monero.svg",
  "./logos/light/optimism.svg",
  "./logos/light/polygon.svg",
  "./logos/light/solana.svg",
  "./logos/light/stellar.svg",
  "./logos/light/tether.svg",
  "./logos/light/tron.svg",
  "./logos/light/usd-coin.svg",
  "./logos/light/xrp.svg",
  "./logos/light/zcash.svg",
  "./manifest.webmanifest",
  "./safari-pinned-tab.svg"
];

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
