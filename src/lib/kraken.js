// Respaldo de precios y gráficas usando la API pública de Kraken.
// Se usa solo si la API de precios de CoinSpace no responde (p. ej. error 403/CORS).

const KRAKEN_BASE = {
  'bitcoin@bitcoin': 'XBT',
  'ethereum@ethereum': 'ETH',
  'ethereum@arbitrum': 'ETH',
  'ethereum@base': 'ETH',
  'ethereum@optimism': 'ETH',
  'binance-coin@binance-smart-chain': 'BNB',
  'xrp@ripple': 'XRP',
  'solana@solana': 'SOL',
  'tron@tron': 'TRX',
  'zcash@zcash': 'ZEC',
  'dogecoin@dogecoin': 'XDG',
  'monero@monero': 'XMR',
  'cardano@cardano': 'ADA',
  'stellar@stellar': 'XLM',
  'bitcoin-cash@bitcoin-cash': 'BCH',
  'litecoin@litecoin': 'LTC',
  'avalanche@avalanche-c-chain': 'AVAX',
  'sui@sui': 'SUI',
  'toncoin@toncoin': 'TON',
  'ethereum-classic@ethereum-classic': 'ETC',
  'kaspa@kaspa': 'KAS',
  'polygon@polygon': 'POL',
  'dash@dash': 'DASH',
  'sonic@sonic': 'S',
  'fantom@fantom': 'FTM',
};

const QUOTES = new Set(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY']);
const fxCache = new Map();

function pairFor(cryptoId, quote) {
  const base = KRAKEN_BASE[cryptoId];
  if (!base || !QUOTES.has(quote)) return null;
  return `${base}${quote}`;
}

// Tipo de cambio USD -> divisa (API gratuita sin clave, con CORS). Se usa cuando
// Kraken no cotiza directamente esa divisa (p. ej. ARS).
export async function getUsdRate(fiat) {
  if (fiat === 'USD') return 1;
  const cached = fxCache.get(fiat);
  if (cached && (Date.now() - cached.ts) < 10 * 60 * 1000) return cached.rate;
  const data = await fetchJSON('https://open.er-api.com/v6/latest/USD', 12000);
  const rates = data?.rates || {};
  let rate = Number(rates[fiat]);
  if (!rate && fiat === 'VEF') rate = Number(rates.VES);
  if (!rate) throw new Error(`No FX rate for ${fiat}`);
  fxCache.set(fiat, { rate, ts: Date.now() });
  return rate;
}

async function fetchJSON(url, timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTicker(pair) {
  const data = await fetchJSON(`https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(pair)}`);
  if (data.error?.length) throw new Error(data.error[0]);
  const key = Object.keys(data.result || {})[0];
  if (!key) throw new Error('Empty ticker');
  return data.result[key];
}

async function fetchOhlc(pair, interval, sinceSeconds) {
  let url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${interval}`;
  if (sinceSeconds) url += `&since=${sinceSeconds}`;
  const data = await fetchJSON(url);
  if (data.error?.length) throw new Error(data.error[0]);
  const key = Object.keys(data.result || {}).find((item) => item !== 'last');
  return key ? data.result[key] : [];
}

export async function fetchKrakenPrices(cryptoIds, fiat) {
  const direct = QUOTES.has(fiat);
  const quote = direct ? fiat : 'USD';
  const fx = direct ? 1 : await getUsdRate(fiat);
  const results = await Promise.all(cryptoIds.map(async (cryptoId) => {
    const pair = pairFor(cryptoId, quote);
    if (!pair) return null;
    try {
      const [ticker, ohlc] = await Promise.all([
        fetchTicker(pair),
        fetchOhlc(pair, 1440).catch(() => []),
      ]);
      const basePrice = Number(ticker.c[0]);
      const price = basePrice * fx;
      if (!Number.isFinite(price)) return null;
      const closes = ohlc.map((candle) => Number(candle[4])).filter(Number.isFinite);
      const len = closes.length;
      const changeFrom = (previous) => {
        if (!previous || !Number.isFinite(previous) || previous === 0) return 0;
        return ((basePrice - previous) / previous) * 100;
      };
      const closeAgo = (days) => (len > days ? closes[len - 1 - days] : null);
      const openRaw = Array.isArray(ticker.o) ? ticker.o[0] : ticker.o;
      const open = Number(openRaw);
      const change1d = len >= 2
        ? changeFrom(closes[len - 2])
        : (Number.isFinite(open) && open > 0 ? ((basePrice - open) / open) * 100 : 0);
      return {
        cryptoId,
        price,
        price_change_1d: change1d,
        price_change_7d: changeFrom(closeAgo(7)),
        price_change_14d: changeFrom(closeAgo(14)),
        price_change_1m: changeFrom(closeAgo(30)),
        price_change_1y: changeFrom(closeAgo(365)),
      };
    } catch (err) {
      console.warn('Kraken fallback price failed', cryptoId, err);
      return null;
    }
  }));
  const filtered = results.filter(Boolean);
  if (!filtered.length) throw new Error('Kraken fallback returned no prices');
  return filtered;
}

const PERIOD_INTERVAL = {
  '1D': 15,
  '7D': 60,
  '14D': 240,
  '1M': 1440,
  '1Y': 1440,
};

const PERIOD_MS = {
  '1D': 24 * 60 * 60 * 1000,
  '7D': 7 * 24 * 60 * 60 * 1000,
  '14D': 14 * 24 * 60 * 60 * 1000,
  '1M': 30 * 24 * 60 * 60 * 1000,
  '1Y': 365 * 24 * 60 * 60 * 1000,
};

export async function fetchKrakenChart(cryptoId, period, fiat) {
  const direct = QUOTES.has(fiat);
  const quote = direct ? fiat : 'USD';
  const fx = direct ? 1 : await getUsdRate(fiat);
  const pair = pairFor(cryptoId, quote);
  if (!pair) throw new Error('Kraken chart not available');
  const interval = PERIOD_INTERVAL[period] || 60;
  const since = Math.floor((Date.now() - (PERIOD_MS[period] || PERIOD_MS['7D'])) / 1000);
  const ohlc = await fetchOhlc(pair, interval, since);
  const series = ohlc
    .map((candle) => [Number(candle[0]) * 1000, Number(candle[4]) * fx])
    .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
  if (!series.length) throw new Error('Kraken chart empty');
  return series;
}
