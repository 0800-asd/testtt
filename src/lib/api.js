import { ed25519 } from '@noble/curves/ed25519';
import { hex } from '@scure/base';
import { PRICE_BASE, RELEASE } from './version.js';
import { fetchKrakenPrices, fetchKrakenChart } from './kraken.js';

const DEVICE_SEED_KEY = '_cs_device_seed';
// Si la API de CoinSpace falla (403/CORS/red), se usa el respaldo durante 5 minutos
// para no encadenar peticiones fallidas.
const PRIMARY_DOWN_MS = 5 * 60 * 1000;
let primaryDownUntil = 0;

function getSeedBytes() {
  let seedHex = null;
  try {
    seedHex = localStorage.getItem(DEVICE_SEED_KEY);
  } catch {}
  if (!seedHex || !/^[0-9a-f]{64}$/i.test(seedHex)) {
    const bytes = new Uint8Array(32);
    globalThis.crypto.getRandomValues(bytes);
    seedHex = hex.encode(bytes);
    try {
      localStorage.setItem(DEVICE_SEED_KEY, seedHex);
    } catch {}
  }
  return hex.decode(seedHex);
}

export function getDeviceSeedBytes() {
  return getSeedBytes();
}

export function getDeviceId() {
  return hex.encode(ed25519.getPublicKey(getSeedBytes()));
}

async function fetchWithTimeout(url, options = {}, timeout = 25000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function signedGet(path, params = {}) {
  if (Date.now() < primaryDownUntil) {
    throw new Error('Price API temporalmente no disponible');
  }
  const seed = getSeedBytes();
  const id = hex.encode(ed25519.getPublicKey(seed));
  const url = new URL(path, PRICE_BASE);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('id', id);
  const urlString = url.toString();
  const date = new Date().toUTCString();
  const base = [
    'get',
    urlString,
    date,
    RELEASE,
  ].join(' ');
  const signature = hex.encode(ed25519.sign(new TextEncoder().encode(base), seed));
  const headers = {
    'X-Release': RELEASE,
    'X-Date': date,
    'Signature': signature,
  };
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const result = await fetchWithTimeout(urlString, { headers });
      primaryDownUntil = 0;
      return result;
    } catch (err) {
      lastError = err;
      if ([401, 403].includes(err.status)) break;
      if (attempt < 1) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }
  }
  primaryDownUntil = Date.now() + PRIMARY_DOWN_MS;
  throw lastError;
}

function chunks(array, size) {
  const result = [];
  for (let i = 0; i < array.length; i += size) {
    result.push(array.slice(i, i + size));
  }
  return result;
}

export async function fetchPrices(cryptoIds, fiat) {
  if (!cryptoIds.length) return [];
  try {
    const groups = await Promise.all(chunks(cryptoIds, 50).map((chunk) => {
      return signedGet('api/v1/prices', {
        cryptoIds: chunk.join(','),
        fiat,
      });
    }));
    return groups.flat();
  } catch (err) {
    console.warn('API de precios de CoinSpace no disponible, usando respaldo Kraken:', err?.message);
    return fetchKrakenPrices(cryptoIds, fiat);
  }
}

const PERIOD_TO_DAYS = {
  '1D': 1,
  '7D': 7,
  '14D': 14,
  '1M': 30,
  '1Y': 365,
};

export async function fetchChart(cryptoId, period, fiat) {
  const days = PERIOD_TO_DAYS[period] || 7;
  try {
    const data = await signedGet(`api/v1/chart/${cryptoId}`, {
      fiat,
      days,
    });
    return data
      .map((item) => [(new Date(item.bucket)).getTime(), item.price])
      .reverse();
  } catch (err) {
    console.warn('Gráfica de CoinSpace no disponible, usando respaldo Kraken:', err?.message);
    return fetchKrakenChart(cryptoId, period, fiat);
  }
}

export async function fetchCatalog() {
  if (Date.now() < primaryDownUntil) throw new Error('Price API temporalmente no disponible');
  try {
    return await fetchWithTimeout(new URL('api/v1/cryptos', PRICE_BASE).toString(), {}, 30000);
  } catch (err) {
    primaryDownUntil = Date.now() + PRIMARY_DOWN_MS;
    throw err;
  }
}

export const PERIODS = ['1D', '7D', '14D', '1M', '1Y'];
