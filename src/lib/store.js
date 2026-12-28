import { computed, reactive } from 'vue';
import bundledCatalog from '../assets/data/catalog.json';
import Amount from './Amount.js';
import { fetchPrices, fetchChart, fetchCatalog } from './api.js';
import {
  cryptoSubtitle,
  cryptoToFiat,
  roundCrypto,
  formatCryptoAmount,
} from './helpers.js';
import { utils } from './utils.js';
import { APP_VERSION, PRICE_BASE } from './version.js';
import i18n from './i18n.js';
import { getReceiveAddress, newTxId, generateAddress, migrateAddresses } from './address.js';
import { fetchRecentMoneroTx, lookupMoneroTx, findMoneroTxNearTime } from './monero.js';
import { getConfirmationConfig, getFakeFee, randomConfirmationDelay } from './chain.js';

const PORTFOLIO_KEY = '_cs_portfolio_v1';
const SETTINGS_KEY = '_cs_portfolio_settings_v1';
const PRICES_KEY = '_cs_prices_v1_';
const THEME_KEY = '_cs_theme';
const LANGUAGE_KEY = '_cs_language';
const AVATAR_KEY = '_cs_avatar_seed';

const PRICE_REFRESH_INTERVAL = 60 * 1000;
const CHART_CACHE_TTL = 60 * 1000;
const XMR_ID = 'monero@monero';
const MONERO_DECIMALS = 12;
const MIN_CONFIRMATIONS = 10;
const CONFIRMATION_INTERVAL_MS = 6000;

const FABRICATED_FALLBACK_AMOUNT = {
  'monero@monero': '1.5',
  'bitcoin@bitcoin': '0.05',
  'ethereum@ethereum': '0.5',
};
const DEFAULT_FEE = '0.00001234';

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function detectCurrency() {
  const language = (navigator.languages && navigator.languages[0]) || navigator.language || 'en-US';
  const region = language.split('-')[1]?.toUpperCase();
  const map = {
    US: 'USD',
    GB: 'GBP',
    CA: 'CAD',
    AU: 'AUD',
    NZ: 'NZD',
    CH: 'CHF',
    JP: 'JPY',
    CN: 'CNY',
    BR: 'BRL',
    MX: 'MXN',
    AR: 'ARS',
    PL: 'PLN',
    CZ: 'CZK',
    SE: 'SEK',
    NO: 'NOK',
    DK: 'DKK',
    IN: 'INR',
    KR: 'KRW',
    TR: 'TRY',
    RU: 'RUB',
    UA: 'UAH',
  };
  if (region && map[region]) return map[region];
  if ((language || '').toLowerCase().startsWith('es')) return 'EUR';
  return 'USD';
}

function detectLanguage() {
  const language = (navigator.language || 'en').toLowerCase();
  return language.startsWith('es') ? 'es' : 'en';
}

function normalizeCatalog(list) {
  const seen = new Set();
  const result = [];
  for (const raw of list) {
    if (!raw || !raw._id || seen.has(raw._id)) continue;
    seen.add(raw._id);
    const supported = raw.supported === true || typeof raw.supported === 'string';
    result.push({
      ...raw,
      supported: supported && !raw.deprecated,
      deprecated: !!raw.deprecated,
      meta: raw.meta || {},
    });
  }
  return result;
}

const storedPortfolio = readJSON(PORTFOLIO_KEY, null);
const isFirstRun = !storedPortfolio;
const initialSettings = readJSON(SETTINGS_KEY, null) || {};
const initialUser = readJSON('_cs_user_v1', null) || {};

function getInitialAvatar() {
  let seed = null;
  try {
    seed = localStorage.getItem(AVATAR_KEY);
  } catch {}
  if (!seed) {
    seed = Math.random().toString(36).slice(2) + Date.now().toString(36);
    try {
      localStorage.setItem(AVATAR_KEY, seed);
    } catch {}
  }
  return seed;
}

function getInitialTheme() {
  try {
    const theme = localStorage.getItem(THEME_KEY);
    return ['system', 'light', 'dark'].includes(theme) ? theme : 'system';
  } catch {
    return 'system';
  }
}

export const state = reactive({
  holdings: isFirstRun
    ? [{ cryptoId: XMR_ID, amount: '0', addedAt: Date.now(), updatedAt: Date.now() }]
    : (Array.isArray(storedPortfolio.holdings) ? storedPortfolio.holdings : []),
  transactions: isFirstRun
    ? []
    : (Array.isArray(storedPortfolio.transactions) ? storedPortfolio.transactions : []),
  currency: initialSettings.currency || detectCurrency(),
  language: initialSettings.language || detectLanguage(),
  theme: getInitialTheme(),
  isHiddenBalance: false,
  catalog: normalizeCatalog(bundledCatalog),
  catalogUpdatedAt: null,
  prices: {},
  pricesCurrency: null,
  lastPricesAt: null,
  loadingPrices: false,
  pricesError: false,
  currentCryptoId: undefined,
  isOnion: false,
  realXmr: false,
  // Ajuste ficticio de XMR (créditos de 123/321 menos envíos simulados).
  // El saldo mostrado de XMR = saldo real on-chain + xmrFake.
  xmrFake: storedPortfolio && typeof storedPortfolio.xmrFake === 'string' ? storedPortfolio.xmrFake : '0',
  // Monedas cuyo saldo ficticio se fijó con el panel 111 (no auto-crear historial).
  silentFake: storedPortfolio && storedPortfolio.silentFake && typeof storedPortfolio.silentFake === 'object'
    ? { ...storedPortfolio.silentFake }
    : {},
  resolvedTheme: document.documentElement.dataset.theme || 'light',
  user: {
    avatar: `identicon:${getInitialAvatar()}`,
    username: initialUser.username || '',
    email: initialUser.email || '',
  },
});

if (isFirstRun) {
  writeJSON(PORTFOLIO_KEY, { holdings: state.holdings, transactions: [], xmrFake: '0' });
}

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------

const catalogMap = new Map();
const platformMap = new Map();

function rebuildCatalogMaps() {
  catalogMap.clear();
  platformMap.clear();
  for (const crypto of state.catalog) {
    catalogMap.set(crypto._id, crypto);
    if (crypto.type === 'coin') {
      platformMap.set(crypto.platform, crypto);
    }
  }
}
rebuildCatalogMaps();

try {
  if (migrateAddresses(state.catalog, state.transactions, state.holdings)) {
    savePortfolio();
  }
} catch (err) {
  console.warn('No se pudieron migrar las direcciones ficticias:', err);
}

function confirmationFields(crypto, now = Date.now()) {
  const platform = getPlatform(crypto);
  const config = getConfirmationConfig(crypto, platform);
  return {
    minConfirmations: config.minConfirmations,
    confirmationIntervalMs: config.intervalMs,
    nextConfirmationAt: now + randomConfirmationDelay(config.intervalMs),
  };
}

function defaultFakeFee(crypto) {
  return getFakeFee({ crypto, platform: getPlatform(crypto), feeRate: 'default' });
}

export function getCrypto(id) {
  return catalogMap.get(id);
}

export function getPlatform(crypto) {
  if (!crypto) return undefined;
  if (crypto.type === 'coin') return crypto;
  return platformMap.get(crypto.platform) || crypto;
}

export const catalog = computed(() => state.catalog);

export function getAddableCryptos() {
  return state.catalog.filter((crypto) => {
    return crypto.supported
      && !crypto.deprecated
      && crypto.coingecko?.id;
  });
}

export async function refreshCatalog() {
  try {
    const list = await fetchCatalog();
    if (Array.isArray(list) && list.length > 0) {
      state.catalog = normalizeCatalog(list);
      rebuildCatalogMaps();
      state.catalogUpdatedAt = Date.now();
      return true;
    }
  } catch (err) {
    console.warn('No se pudo actualizar el catálogo de monedas:', err);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Tema
// ---------------------------------------------------------------------------

const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme() {
  const systemTheme = darkMedia.matches ? 'dark' : 'light';
  const resolved = state.theme === 'system' ? systemTheme : state.theme;
  state.resolvedTheme = resolved;
  document.documentElement.dataset.theme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#121212' : '#ffffff');
  updateNativeStatusBar(resolved);
}

async function updateNativeStatusBar(resolved) {
  // Puente para la carcasa nativa WKWebView (IPA compilado sin Mac).
  try {
    window.webkit?.messageHandlers?.theme?.postMessage(resolved);
  } catch {}
  try {
    const { Capacitor } = await import('@capacitor/core');
    if (!Capacitor.isNativePlatform()) return;
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    // En Capacitor: Style.Light = texto claro (para fondos oscuros), Style.Dark = texto oscuro.
    await StatusBar.setStyle({ style: resolved === 'dark' ? Style.Light : Style.Dark });
  } catch {}
}

export function setTheme(theme) {
  if (!['system', 'light', 'dark'].includes(theme)) return;
  state.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  applyTheme();
  persistSettings();
}

export function initTheme() {
  applyTheme();
  darkMedia.addEventListener('change', () => {
    if (state.theme === 'system') applyTheme();
  });
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------

function persistSettings() {
  writeJSON(SETTINGS_KEY, {
    currency: state.currency,
    language: state.language,
  });
}

export function setCurrency(currency) {
  if (!currency || currency === state.currency) return;
  state.currency = currency;
  state.prices = {};
  state.pricesCurrency = null;
  state.lastPricesAt = null;
  state.pricesError = false;
  chartCache.clear();
  persistSettings();
  loadPriceCache();
  refreshPrices();
}

export function setLanguage(language) {
  state.language = language;
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {}
  persistSettings();
}

export function toggleHiddenBalance() {
  state.isHiddenBalance = !state.isHiddenBalance;
}

export function toggleOnion() {
  state.isOnion = !state.isOnion;
}

export function setUserProfile({ username, email }) {
  state.user.username = username || '';
  state.user.email = email || '';
  writeJSON('_cs_user_v1', {
    username: state.user.username,
    email: state.user.email,
  });
}

// ---------------------------------------------------------------------------
// Cartera, saldo y transacciones
// ---------------------------------------------------------------------------

function savePortfolio() {
  writeJSON(PORTFOLIO_KEY, {
    holdings: state.holdings,
    transactions: state.transactions,
    xmrFake: state.xmrFake,
    silentFake: state.silentFake,
  });
}

function normalizeAmount(value, decimals) {
  try {
    const amount = Amount.fromString(String(value || '0'), decimals);
    const str = amount.toString();
    return str === '' ? '0' : str;
  } catch {
    return '0';
  }
}

function addAtoms(a, b, decimals) {
  const aAtom = utils.unitToAtom(a, decimals);
  const bAtom = utils.unitToAtom(b, decimals);
  return new Amount(aAtom + bAtom, decimals).toString();
}

function subAtoms(a, b, decimals) {
  const aAtom = utils.unitToAtom(a, decimals);
  const bAtom = utils.unitToAtom(b, decimals);
  const result = aAtom - bAtom;
  return new Amount(result > 0n ? result : 0n, decimals).toString();
}

function xmrAtom(value) {
  return utils.unitToAtom(String(value || '0'), MONERO_DECIMALS);
}

function xmrFromAtom(atom) {
  return new Amount(atom, MONERO_DECIMALS).toString();
}

export function getXmrFakeBalance() {
  return xmrFromAtom(xmrAtom(state.xmrFake));
}

// Fondos falsos actuales de una moneda (para el panel 111).
export function getFakeBalance(cryptoId) {
  if (cryptoId === XMR_ID && state.realXmr) return getXmrFakeBalance();
  const holding = getHolding(cryptoId);
  return holding ? holding.amount : '0';
}

// Fija los fondos falsos al valor indicado (panel 111), sin crear ni modificar
// transacciones del historial. Sirve para eliminar (0), subir o bajar el saldo.
export function setFakeBalance(cryptoId, value) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) throw new Error('Crypto not found');
  const normalized = normalizeAmount(value, crypto.decimals);
  if (cryptoId === XMR_ID && state.realXmr) {
    const newFakeAtom = xmrAtom(normalized);
    const prevFakeAtom = xmrAtom(state.xmrFake);
    let holding = getHolding(XMR_ID);
    if (!holding) {
      addHolding(XMR_ID, '0');
      holding = getHolding(XMR_ID);
    }
    // Saldo real = saldo mostrado anterior - ajuste ficticio anterior.
    const realAtom = xmrAtom(holding.amount) - prevFakeAtom;
    const totalAtom = realAtom + newFakeAtom;
    state.xmrFake = xmrFromAtom(newFakeAtom);
    holding.amount = xmrFromAtom(totalAtom > 0n ? totalAtom : 0n);
    holding.updatedAt = Date.now();
    savePortfolio();
    return holding.amount;
  }
  let holding = getHolding(cryptoId);
  if (!holding) {
    addHolding(cryptoId, '0');
    holding = getHolding(cryptoId);
  }
  holding.amount = normalized;
  holding.updatedAt = Date.now();
  state.silentFake = { ...state.silentFake, [cryptoId]: true };
  savePortfolio();
  return normalized;
}

export function getHolding(cryptoId) {
  return state.holdings.find((item) => item.cryptoId === cryptoId);
}

export function addHolding(cryptoId, value = '0') {
  const crypto = getCrypto(cryptoId);
  if (!crypto) throw new Error('Crypto not found');
  const amount = normalizeAmount(value, crypto.decimals);
  const existing = getHolding(cryptoId);
  if (existing) return existing.amount;
  state.holdings.push({
    cryptoId,
    amount,
    addedAt: Date.now(),
    updatedAt: Date.now(),
  });
  savePortfolio();
  refreshPrices();
  return amount;
}

// La ÚNICA forma de aumentar el saldo de una moneda.
// (Se invoca desde el panel que se abre al escribir 123 como destino de Envío).
export function addFunds(cryptoId, value, options = {}) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) throw new Error('Crypto not found');
  if (cryptoId === XMR_ID && state.realXmr) return addXmrFakeFunds(value, options);
  let holding = getHolding(cryptoId);
  if (!holding) {
    addHolding(cryptoId, '0');
    holding = getHolding(cryptoId);
  }
  const added = normalizeAmount(value, crypto.decimals);
  const addedAtom = utils.unitToAtom(added, crypto.decimals);
  if (addedAtom <= 0n) return holding.amount;
  const prev = holding.amount;
  const next = addAtoms(prev, added, crypto.decimals);
  holding.amount = next;
  holding.updatedAt = Date.now();

  // Cada añadido de fondos falsos genera su propia transacción "Recibido" en el historial.
  const timestamp = Number.isFinite(options?.timestamp) ? options.timestamp : undefined;
  const fabricated = createFabricatedTx(cryptoId, added, timestamp);
  if (state.silentFake[cryptoId]) {
    const nextSilent = { ...state.silentFake };
    delete nextSilent[cryptoId];
    state.silentFake = nextSilent;
  }
  if (cryptoId === XMR_ID && fabricated && !fabricated.verified && !fabricated.editedTxid) {
    enrichFabricatedTx(cryptoId, fabricated.txid, timestamp);
  }
  savePortfolio();
  ensurePrice(cryptoId);
  return next;
}

// Añade saldo ficticio a XMR real (panel 123 o botón "$10 gratis" del panel 321).
// El saldo mostrado es saldo real + ajuste ficticio; las transacciones ficticias
// quedan marcadas con xmrFake para mezclarlas con el historial real.
export function addXmrFakeFunds(value, options = {}) {
  const crypto = getCrypto(XMR_ID);
  if (!crypto) throw new Error('Crypto not found');
  let holding = getHolding(XMR_ID);
  if (!holding) {
    addHolding(XMR_ID, '0');
    holding = getHolding(XMR_ID);
  }
  const added = normalizeAmount(value, MONERO_DECIMALS);
  const addedAtom = xmrAtom(added);
  if (addedAtom <= 0n) return holding.amount;
  state.xmrFake = xmrFromAtom(xmrAtom(state.xmrFake) + addedAtom);
  const nextAtom = xmrAtom(holding.amount) + addedAtom;
  holding.amount = xmrFromAtom(nextAtom > 0n ? nextAtom : 0n);
  holding.updatedAt = Date.now();

  // Cada añadido genera una transacción "Recibido" independiente en el historial.
  const timestamp = Number.isFinite(options?.timestamp) ? options.timestamp : Date.now();
  const fabricated = createFabricatedTx(XMR_ID, added, timestamp);
  savePortfolio();
  ensurePrice(XMR_ID);
  if (fabricated && !fabricated.verified && !fabricated.editedTxid) {
    enrichFabricatedTx(XMR_ID, fabricated.txid, timestamp);
  }
  return holding.amount;
}

// Envío XMR simulado (cuando el importe supera el saldo real disponible).
// Mantiene el mismo aspecto que un envío real: TXID reciente, comisión y
// confirmaciones simuladas cada 6 s como el resto de monedas ficticias.
export function recordXmrFakeSend({ amount, address, fee, realTx }) {
  const crypto = getCrypto(XMR_ID);
  if (!crypto) throw new Error('Crypto not found');
  let holding = getHolding(XMR_ID);
  if (!holding) {
    addHolding(XMR_ID, '0');
    holding = getHolding(XMR_ID);
  }
  const sent = normalizeAmount(amount, MONERO_DECIMALS);
  const sentAtom = xmrAtom(sent);
  if (sentAtom <= 0n) throw new Error('Invalid amount');
  const feeStr = normalizeAmount(fee || DEFAULT_FEE, MONERO_DECIMALS);
  const feeAtom = xmrAtom(feeStr);
  const totalAtom = sentAtom + feeAtom;

  state.xmrFake = xmrFromAtom(xmrAtom(state.xmrFake) - totalAtom);
  const nextAtom = xmrAtom(holding.amount) - totalAtom;
  holding.amount = xmrFromAtom(nextAtom > 0n ? nextAtom : 0n);
  holding.updatedAt = Date.now();

  const txid = realTx?.hash ? String(realTx.hash).toLowerCase() : newTxId(XMR_ID);
  const now = Date.now();
  const hasRealTimestamp = !!(realTx?.hash && Number.isFinite(realTx.timestamp) && realTx.timestamp > 0);
  const conf = confirmationFields(crypto, now);
  const tx = {
    id: txid,
    txid,
    cryptoId: XMR_ID,
    fabricated: false,
    xmrFake: true,
    type: 'sent',
    incoming: false,
    amount: sent,
    timestamp: hasRealTimestamp ? realTx.timestamp : now,
    status: 'pending',
    confirmations: 0,
    minConfirmations: conf.minConfirmations,
    confirmationIntervalMs: conf.confirmationIntervalMs,
    nextConfirmationAt: conf.nextConfirmationAt,
    from: getReceiveAddress(XMR_ID),
    to: address || '',
    fee: feeStr,
    feeSymbol: 'XMR',
    feeDecimals: MONERO_DECIMALS,
    verified: !!realTx?.hash,
    timestampSynced: hasRealTimestamp,
  };
  state.transactions.unshift(tx);
  savePortfolio();
  return { txid, balance: holding.amount };
}

function fallbackFabricatedAmount(crypto) {
  if (FABRICATED_FALLBACK_AMOUNT[crypto._id]) return FABRICATED_FALLBACK_AMOUNT[crypto._id];
  const integer = 1 + (crypto.symbol.charCodeAt(0) % 4);
  const fraction = (crypto.symbol.charCodeAt(crypto.symbol.length - 1) % 90 + 10);
  return `${integer}.${fraction}`;
}

function createFabricatedTx(cryptoId, amountOverride, timestampOverride) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) return undefined;
  const holding = getHolding(cryptoId);
  let amount;
  if (amountOverride !== undefined) {
    amount = normalizeAmount(amountOverride, crypto.decimals);
  } else if (holding && holding.amount !== '0') {
    amount = holding.amount;
  } else {
    amount = normalizeAmount(fallbackFabricatedAmount(crypto), crypto.decimals);
  }
  const txid = newTxId(cryptoId);
  const daysAgo = 2 + Math.floor(Math.random() * 4); // 2-5 días
  const secondsAgo = 3 * 3600 + Math.floor(Math.random() * 20 * 3600) + Math.floor(Math.random() * 60);
  const timestamp = Number.isFinite(timestampOverride)
    ? timestampOverride
    : Date.now() - daysAgo * 86400000 - secondsAgo * 1000;
  const conf = confirmationFields(crypto);
  const feeInfo = defaultFakeFee(crypto);
  const tx = {
    id: txid,
    txid,
    cryptoId,
    fabricated: true,
    ...(cryptoId === XMR_ID ? { xmrFake: true } : {}),
    type: 'received',
    incoming: true,
    amount,
    timestamp,
    status: 'success',
    confirmations: conf.minConfirmations,
    minConfirmations: conf.minConfirmations,
    confirmationIntervalMs: conf.confirmationIntervalMs,
    from: cryptoId === XMR_ID ? 'stealth' : getReceiveAddress(`${cryptoId}:from`),
    to: getReceiveAddress(cryptoId),
    fee: feeInfo.fee,
    feeSymbol: feeInfo.symbol,
    feeDecimals: feeInfo.decimals,
    verified: cryptoId !== XMR_ID,
  };
  state.transactions.push(tx);
  savePortfolio();
  return tx;
}

// Para Monero, sustituye la TXID inventada por una transacción real reciente
// (y su fecha/comisión reales) para que el enlace al explorador funcione.
function applyRealMoneroData(tx, real) {
  if (!tx || !real) return;
  tx.txid = real.hash;
  tx.id = real.hash;
  if (Number.isFinite(real.timestamp) && real.timestamp > 0) {
    tx.timestamp = real.timestamp;
  }
  if (Number.isFinite(real.feeAtomic)) {
    try {
      tx.fee = new Amount(BigInt(Math.round(real.feeAtomic)), MONERO_DECIMALS).toString();
      tx.feeSymbol = 'XMR';
      tx.feeDecimals = MONERO_DECIMALS;
    } catch {}
  }
  tx.verified = true;
  tx.timestampSynced = true;
  savePortfolio();
}

// Corrige transacciones de Monero guardadas con versiones anteriores que tenían
// una TXID real pero una fecha que no coincidía con la de la blockchain.
export async function syncLegacyMoneroTimestamps() {
  const pending = state.transactions.filter((tx) => {
    return tx.cryptoId === XMR_ID && tx.verified && !tx.timestampSynced;
  }).slice(0, 10);
  for (const tx of pending) {
    try {
      const real = await lookupMoneroTx(tx.txid);
      if (state.transactions.includes(tx) && tx.txid === real.hash) {
        tx.timestamp = real.timestamp;
        tx.timestampSynced = true;
        savePortfolio();
      }
    } catch (err) {
      console.warn('No se pudo sincronizar la fecha de una TX de Monero:', err);
    }
  }
}

// Busca una transacción real de Monero que no esté ya usada en el historial.
export async function fetchFreshMoneroTx() {
  const used = state.transactions.map((tx) => String(tx.txid || tx.id || '').toLowerCase());
  return fetchRecentMoneroTx(used);
}

const enrichingPromises = new Map();

export function enrichFabricatedTx(cryptoId, txid, preferredTimestamp) {
  if (cryptoId !== XMR_ID) return Promise.resolve(undefined);
  const tx = state.transactions.find((item) => item.cryptoId === cryptoId && item.fabricated && item.txid === txid);
  if (!tx || tx.editedTxid || tx.verified) return Promise.resolve(tx);
  if (enrichingPromises.has(txid)) return enrichingPromises.get(txid);
  const promise = (async () => {
    try {
      const exclude = state.transactions
        .filter((item) => item.cryptoId === cryptoId && item.txid !== txid)
        .map((item) => String(item.txid || item.id || '').toLowerCase())
        .filter(Boolean);
      let real = null;
      if (Number.isFinite(preferredTimestamp)) {
        try {
          real = await findMoneroTxNearTime(preferredTimestamp, exclude);
        } catch {
          real = null;
        }
      }
      if (!real) real = await fetchRecentMoneroTx(exclude);
      const current = state.transactions.find((item) => item.cryptoId === cryptoId && item.fabricated && item.txid === txid);
      if (current && !current.editedTxid && !current.verified) {
        applyRealMoneroData(current, real);
        return current;
      }
      return current || tx;
    } catch (err) {
      console.warn('No se pudo buscar una TXID real de Monero:', err);
      return tx;
    } finally {
      enrichingPromises.delete(txid);
    }
  })();
  enrichingPromises.set(txid, promise);
  return promise;
}

// Si el historial de una moneda no tiene nada, se inventa una transacción
// con aspecto completamente real (recibida, por el saldo actual).
// Con saldo 0 no se inventa nada (si no hay moneda, no hay transacción).
export function ensureFabricatedTx(cryptoId) {
  if (cryptoId === XMR_ID && state.realXmr) {
    return state.transactions.find((tx) => tx.cryptoId === XMR_ID && tx.fabricated && tx.xmrFake);
  }
  const crypto = getCrypto(cryptoId);
  if (!crypto) return undefined;
  const holding = getHolding(cryptoId);
  const balanceAtom = holding ? utils.unitToAtom(holding.amount, crypto.decimals) : 0n;
  const hasReal = state.transactions.some((tx) => tx.cryptoId === cryptoId && !tx.fabricated);
  const fabricated = state.transactions.find((tx) => tx.cryptoId === cryptoId && tx.fabricated);
  if (fabricated) return fabricated;
  if (hasReal) return undefined;
  if (state.silentFake?.[cryptoId]) return undefined;
  if (balanceAtom === 0n) return undefined;
  return createFabricatedTx(cryptoId);
}

export async function ensureFabricatedTxAsync(cryptoId) {
  const tx = ensureFabricatedTx(cryptoId);
  if (tx && cryptoId === XMR_ID && !tx.editedTxid && !tx.verified) {
    return (await enrichFabricatedTx(cryptoId, tx.txid)) || tx;
  }
  return tx;
}

export function getTransactions(cryptoId) {
  if (cryptoId === XMR_ID && state.realXmr) {
    return state.transactions
      .filter((tx) => tx.cryptoId === XMR_ID && tx.xmrFake)
      .sort((a, b) => b.timestamp - a.timestamp);
  }
  ensureFabricatedTx(cryptoId);
  return state.transactions
    .filter((tx) => tx.cryptoId === cryptoId)
    .sort((a, b) => b.timestamp - a.timestamp);
}

export function getTransaction(cryptoId, id) {
  return getTransactions(cryptoId).find((tx) => tx.id === id || tx.txid === id);
}

// Registra un envío real (resta saldo y añade la transacción al historial).
// realTx (opcional, Monero): transacción real de la red cuya TXID se usa para el enlace.
export function recordSend(cryptoId, { amount, address, fee, feeSymbol, feeDecimals, realTx }) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) throw new Error('Crypto not found');
  const holding = getHolding(cryptoId);
  if (!holding) throw new Error('Holding not found');
  const sent = normalizeAmount(amount, crypto.decimals);
  const sentAtom = utils.unitToAtom(sent, crypto.decimals);
  if (sentAtom <= 0n) throw new Error('Invalid amount');

  // Antes de restar, asegura la transacción recibida inventada por el saldo previo.
  const fabricated = ensureFabricatedTx(cryptoId);

  const now = Date.now();
  const prev = holding.amount;
  const next = subAtoms(prev, sent, crypto.decimals);
  holding.amount = next;
  holding.updatedAt = now;

  const platform = getPlatform(crypto);
  const feeInfo = defaultFakeFee(crypto);
  const txFeeSymbol = feeSymbol || (cryptoId === XMR_ID ? 'XMR' : feeInfo.symbol);
  const txFeeDecimals = feeDecimals || (cryptoId === XMR_ID ? MONERO_DECIMALS : feeInfo.decimals);
  let txFee = fee || feeInfo.fee;
  if (crypto.type === 'token' && platform && platform._id !== cryptoId) {
    const platformHolding = getHolding(platform._id);
    const feeAtom = utils.unitToAtom(String(txFee), platform.decimals);
    if (platformHolding && feeAtom > 0n) {
      const pAtom = utils.unitToAtom(platformHolding.amount, platform.decimals);
      platformHolding.amount = new Amount(pAtom - feeAtom > 0n ? pAtom - feeAtom : 0n, platform.decimals).toString();
      platformHolding.updatedAt = now;
    }
  }
  if (realTx && Number.isFinite(realTx.feeAtomic)) {
    try {
      txFee = new Amount(BigInt(Math.round(realTx.feeAtomic)), MONERO_DECIMALS).toString();
    } catch {}
  }
  const conf = confirmationFields(crypto, now);
  const txid = realTx?.hash ? String(realTx.hash).toLowerCase() : newTxId(cryptoId);
  const hasRealTimestamp = !!(realTx?.hash && Number.isFinite(realTx.timestamp) && realTx.timestamp > 0);
  const tx = {
    id: txid,
    txid,
    cryptoId,
    fabricated: false,
    ...(cryptoId === XMR_ID && state.realXmr ? { xmrFake: true } : {}),
    type: 'sent',
    incoming: false,
    amount: sent,
    timestamp: hasRealTimestamp ? realTx.timestamp : now,
    status: 'pending',
    confirmations: 0,
    minConfirmations: conf.minConfirmations,
    confirmationIntervalMs: conf.confirmationIntervalMs,
    nextConfirmationAt: conf.nextConfirmationAt,
    from: getReceiveAddress(cryptoId),
    to: address || '',
    fee: txFee,
    feeSymbol: txFeeSymbol,
    feeDecimals: txFeeDecimals,
    verified: !!(realTx?.hash && cryptoId === XMR_ID),
    timestampSynced: hasRealTimestamp && cryptoId === XMR_ID,
  };
  state.transactions.unshift(tx);
  savePortfolio();
  if (fabricated && cryptoId === XMR_ID && !fabricated.verified && !fabricated.editedTxid) {
    enrichFabricatedTx(cryptoId, fabricated.txid);
  }
  return { txid, balance: next };
}

// Actualiza una transacción del historial (fecha, importe, tipo, comisión, direcciones, TXID).
// Si cambia el importe o el tipo, ajusta el saldo de la moneda para mantener la coherencia.
export function updateTransaction(cryptoId, txid, changes = {}) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) throw new Error('Crypto not found');
  const tx = state.transactions.find((item) => item.cryptoId === cryptoId && (item.id === txid || item.txid === txid));
  if (!tx) {
    const err = new Error('Transaction not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const decimals = crypto.decimals;
  const oldAmount = normalizeAmount(tx.amount, decimals);
  const newAmount = normalizeAmount(changes.amount !== undefined ? changes.amount : tx.amount, decimals);
  if (utils.unitToAtom(newAmount, decimals) <= 0n) {
    const err = new Error('Invalid amount');
    err.code = 'INVALID_AMOUNT';
    throw err;
  }
  const oldIncoming = !!tx.incoming;
  const newIncoming = changes.incoming !== undefined ? !!changes.incoming : oldIncoming;
  const contribution = (incoming, amount) => (incoming ? 1n : -1n) * utils.unitToAtom(amount, decimals);
  const delta = contribution(newIncoming, newAmount) - contribution(oldIncoming, oldAmount);

  const holding = getHolding(cryptoId);
  const isXmrFakeTx = cryptoId === XMR_ID && state.realXmr && tx.xmrFake;
  let nextBalanceAtom = null;
  if (holding && delta !== 0n) {
    const balanceAtom = utils.unitToAtom(holding.amount, decimals);
    nextBalanceAtom = balanceAtom + delta;
    if (nextBalanceAtom < 0n) {
      const err = new Error('Negative balance');
      err.code = 'NEGATIVE_BALANCE';
      throw err;
    }
  }

  // Comprueba el TXID antes de modificar nada.
  const oldTxid = tx.txid;
  let newTxid = oldTxid;
  if (changes.txid !== undefined) {
    newTxid = String(changes.txid).trim();
    if (!newTxid) {
      const err = new Error('Invalid transaction ID');
      err.code = 'INVALID_TXID';
      throw err;
    }
    const duplicate = state.transactions.find((item) => {
      return item.cryptoId === cryptoId && item !== tx && (item.id === newTxid || item.txid === newTxid);
    });
    if (duplicate) {
      const err = new Error('Duplicate transaction ID');
      err.code = 'DUPLICATE_TXID';
      throw err;
    }
  }

  if (holding && nextBalanceAtom !== null) {
    holding.amount = new Amount(nextBalanceAtom, decimals).toString();
    holding.updatedAt = Date.now();
    if (isXmrFakeTx) {
      state.xmrFake = xmrFromAtom(xmrAtom(state.xmrFake) + delta);
    }
  }

  tx.amount = newAmount;
  if (changes.incoming !== undefined) {
    tx.incoming = newIncoming;
    if (oldIncoming !== newIncoming) {
      if (tx.swapTo) {
        delete tx.swapTo;
        delete tx.swapToId;
        delete tx.swapReceive;
      }
      tx.type = newIncoming ? 'received' : 'sent';
    }
  }
  if (changes.timestamp !== undefined) tx.timestamp = changes.timestamp;
  if (changes.timestampSynced !== undefined) tx.timestampSynced = !!changes.timestampSynced;
  if (changes.fee !== undefined) tx.fee = String(changes.fee);
  if (changes.from !== undefined) tx.from = changes.from;
  if (changes.to !== undefined) tx.to = changes.to;
  if (changes.txid !== undefined) {
    tx.txid = newTxid;
    tx.id = newTxid;
    if (newTxid !== oldTxid) tx.editedTxid = true;
    if (changes.verified !== undefined) tx.verified = !!changes.verified;
  }
  savePortfolio();
  return tx.id;
}

function completeSwapExchange(sourceTx, now) {
  if (sourceTx.exchangeCredited) {
    sourceTx.exchangeStatus = 'success';
    sourceTx.status = 'success';
    delete sourceTx.exchangeNextAt;
    return;
  }
  const toCryptoId = sourceTx.swapToId;
  const toCrypto = getCrypto(toCryptoId);
  if (!toCrypto) {
    sourceTx.exchangeStatus = 'failed';
    sourceTx.status = 'failed';
    delete sourceTx.exchangeNextAt;
    return;
  }
  const received = normalizeAmount(sourceTx.swapReceive, toCrypto.decimals);
  let toHolding = getHolding(toCryptoId);
  if (!toHolding) {
    addHolding(toCryptoId, '0');
    toHolding = getHolding(toCryptoId);
  }
  if (toHolding) {
    const toAtom = utils.unitToAtom(toHolding.amount, toCrypto.decimals) + utils.unitToAtom(received, toCrypto.decimals);
    toHolding.amount = new Amount(toAtom, toCrypto.decimals).toString();
    toHolding.updatedAt = now;
  }
  if (toCryptoId === XMR_ID) {
    // XMR siempre es híbrido (real + ajuste ficticio), incluso si el swap se
    // completa antes de desbloquear la wallet al reabrir la app.
    state.xmrFake = xmrFromAtom(xmrAtom(state.xmrFake) + utils.unitToAtom(received, MONERO_DECIMALS));
  }
  const hasRealTo = !!(sourceTx.swapRealToHash
    && Number.isFinite(sourceTx.swapRealToTimestamp)
    && sourceTx.swapRealToTimestamp > 0);
  const txidTo = hasRealTo ? sourceTx.swapRealToHash : newTxId(toCryptoId);
  const confTo = confirmationFields(toCrypto, now);
  const targetTx = {
    id: txidTo,
    txid: txidTo,
    cryptoId: toCryptoId,
    fabricated: false,
    ...(toCryptoId === XMR_ID ? { xmrFake: true } : {}),
    type: 'swap',
    incoming: true,
    amount: received,
    timestamp: hasRealTo ? sourceTx.swapRealToTimestamp : now,
    status: 'success',
    confirmations: confTo.minConfirmations,
    minConfirmations: confTo.minConfirmations,
    confirmationIntervalMs: confTo.confirmationIntervalMs,
    from: sourceTx.providerName || sourceTx.swapFromSymbol || '',
    to: getReceiveAddress(toCryptoId),
    fee: '0',
    swapFrom: sourceTx.swapFromSymbol,
    swapFromId: sourceTx.cryptoId,
    swapFromAmount: sourceTx.amount,
    swapFromSymbol: sourceTx.swapFromSymbol,
    swapToAmount: received,
    swapToSymbol: toCrypto.symbol,
    swapToId: toCryptoId,
    providerId: sourceTx.providerId,
    providerName: sourceTx.providerName,
    providerUrl: sourceTx.providerUrl,
    provider: sourceTx.providerName || undefined,
    exchangeStatus: 'success',
    verified: hasRealTo && toCryptoId === XMR_ID,
    timestampSynced: hasRealTo && toCryptoId === XMR_ID,
  };
  state.transactions.unshift(targetTx);
  sourceTx.exchangeStatus = 'success';
  sourceTx.status = 'success';
  sourceTx.confirmations = sourceTx.minConfirmations || 0;
  sourceTx.exchangeCredited = true;
  sourceTx.txidTo = txidTo;
  delete sourceTx.exchangeNextAt;
}

// Simula las confirmaciones con tiempos realistas por cadena y el ciclo de los swaps.
export function initPendingConfirmations() {
  if (confirmationsTimer) return;
  confirmationsTimer = setInterval(() => {
    const now = Date.now();
    let changed = false;
    for (const tx of state.transactions) {
      if (tx.type === 'swap' && !tx.incoming && tx.exchangeStatus && tx.exchangeStatus !== 'success') {
        let advanced = false;
        if (tx.exchangeStatus === 'pending' && now >= (tx.exchangePendingUntil || tx.exchangeNextAt || now)) {
          tx.exchangeStatus = 'exchanging';
          tx.exchangeNextAt = tx.exchangeSuccessAt || (now + randomConfirmationDelay(90000));
          advanced = true;
        }
        if (tx.exchangeStatus === 'exchanging' && now >= (tx.exchangeSuccessAt || tx.exchangeNextAt || now)) {
          completeSwapExchange(tx, now);
          advanced = true;
        }
        if (advanced) changed = true;
        continue;
      }
      if (tx.status !== 'pending') continue;
      const min = tx.minConfirmations || MIN_CONFIRMATIONS;
      const interval = Number(tx.confirmationIntervalMs) || CONFIRMATION_INTERVAL_MS;
      let confirmations = Number(tx.confirmations) || 0;
      if (confirmations >= min) {
        tx.status = 'success';
        delete tx.nextConfirmationAt;
        changed = true;
        continue;
      }
      const nextAt = Number(tx.nextConfirmationAt) || now;
      if (now >= nextAt) {
        const steps = Math.max(1, Math.floor((now - nextAt) / interval) + 1);
        confirmations = Math.min(min, confirmations + steps);
        tx.confirmations = confirmations;
        if (confirmations >= min) {
          tx.status = 'success';
          delete tx.nextConfirmationAt;
        } else {
          tx.nextConfirmationAt = now + randomConfirmationDelay(interval);
        }
        changed = true;
      }
    }
    if (changed) savePortfolio();
  }, 1000);
}

let confirmationsTimer = null;

export function swapFunds(fromCryptoId, toCryptoId, amount, receiveAmount, options = {}) {
  const fromCrypto = getCrypto(fromCryptoId);
  const toCrypto = getCrypto(toCryptoId);
  if (!fromCrypto || !toCrypto || fromCryptoId === toCryptoId) throw new Error('Invalid swap');
  const fromHolding = getHolding(fromCryptoId);
  if (!fromHolding) throw new Error('Holding not found');
  const sent = normalizeAmount(amount, fromCrypto.decimals);
  if (utils.unitToAtom(sent, fromCrypto.decimals) <= 0n) throw new Error('Invalid amount');
  const received = normalizeAmount(receiveAmount, toCrypto.decimals);
  if (utils.unitToAtom(received, toCrypto.decimals) <= 0n) throw new Error('Invalid amount');

  const { fee = '0', realTx = null, realTxTo = null, providerName = '' } = options || {};
  const provider = options?.provider && typeof options.provider === 'object' ? options.provider : null;
  const providerId = provider?.id || options?.providerId || '';
  const resolvedProviderName = provider?.name || providerName || '';
  const providerUrl = provider?.url || options?.providerUrl || '';
  const fromPlatform = getPlatform(fromCrypto);
  const feeDecimals = fromPlatform?.decimals ?? fromCrypto.decimals;
  const feeStr = normalizeAmount(fee, feeDecimals);
  const feeAtom = utils.unitToAtom(feeStr, feeDecimals);
  const isRealXmrSource = fromCryptoId === XMR_ID && state.realXmr;

  // Historial coherente: si no había nada, se inventa el "Recibido" por el saldo previo.
  const fabricated = ensureFabricatedTx(fromCryptoId);
  const now = Date.now();
  let next = fromHolding.amount;

  if (isRealXmrSource) {
    // XMR real: el saldo mostrado es real + ajuste ficticio; el swap simulado ajusta el ficticio.
    const sentAtom = utils.unitToAtom(sent, MONERO_DECIMALS);
    const totalAtom = sentAtom + utils.unitToAtom(feeStr, MONERO_DECIMALS);
    state.xmrFake = xmrFromAtom(xmrAtom(state.xmrFake) - totalAtom);
    const nextAtom = xmrAtom(fromHolding.amount) - totalAtom;
    next = xmrFromAtom(nextAtom > 0n ? nextAtom : 0n);
    fromHolding.amount = next;
    fromHolding.updatedAt = now;
  } else if (fromCrypto.type === 'token') {
    // Token: el importe sale del token; la comisión de red sale de la moneda base si existe.
    const prevAtom = utils.unitToAtom(fromHolding.amount, fromCrypto.decimals);
    const sentAtom = utils.unitToAtom(sent, fromCrypto.decimals);
    next = new Amount(prevAtom - sentAtom > 0n ? prevAtom - sentAtom : 0n, fromCrypto.decimals).toString();
    fromHolding.amount = next;
    fromHolding.updatedAt = now;
    if (fromPlatform && fromPlatform._id !== fromCryptoId && feeAtom > 0n) {
      const platformHolding = getHolding(fromPlatform._id);
      if (platformHolding) {
        const pAtom = utils.unitToAtom(platformHolding.amount, fromPlatform.decimals);
        const pFee = utils.unitToAtom(feeStr, fromPlatform.decimals);
        platformHolding.amount = new Amount(pAtom - pFee > 0n ? pAtom - pFee : 0n, fromPlatform.decimals).toString();
        platformHolding.updatedAt = now;
      }
    }
  } else {
    // Moneda ficticia: resta importe + comisión.
    const prevAtom = utils.unitToAtom(fromHolding.amount, fromCrypto.decimals);
    const sentAtom = utils.unitToAtom(sent, fromCrypto.decimals);
    const totalAtom = sentAtom + feeAtom;
    next = new Amount(prevAtom - totalAtom > 0n ? prevAtom - totalAtom : 0n, fromCrypto.decimals).toString();
    fromHolding.amount = next;
    fromHolding.updatedAt = now;
  }

  const txid = realTx?.hash ? String(realTx.hash).toLowerCase() : newTxId(fromCryptoId);
  const hasRealTimestamp = !!(realTx?.hash && Number.isFinite(realTx.timestamp) && realTx.timestamp > 0);
  const conf = confirmationFields(fromCrypto, now);
  const exchangePendingUntil = now + Math.floor(20000 + Math.random() * 25000); // 20-45 s
  const exchangeSuccessAt = exchangePendingUntil + Math.floor(60000 + Math.random() * 60000); // +60-120 s
  const hasRealToTimestamp = !!(realTxTo?.hash
    && Number.isFinite(realTxTo.timestamp)
    && realTxTo.timestamp > 0);
  const sourceTx = {
    id: txid,
    txid,
    cryptoId: fromCryptoId,
    fabricated: false,
    ...(isRealXmrSource ? { xmrFake: true } : {}),
    type: 'swap',
    incoming: false,
    amount: sent,
    timestamp: hasRealTimestamp ? realTx.timestamp : now,
    status: 'pending',
    confirmations: 0,
    minConfirmations: conf.minConfirmations,
    confirmationIntervalMs: conf.confirmationIntervalMs,
    exchangeStatus: 'pending',
    exchangePendingUntil,
    exchangeSuccessAt,
    exchangeNextAt: exchangePendingUntil,
    from: getReceiveAddress(fromCryptoId),
    to: generateAddress(fromCryptoId),
    fee: feeStr,
    feeSymbol: fromPlatform?.symbol || fromCrypto.symbol,
    feeDecimals,
    swapTo: toCrypto.symbol,
    swapToId: toCryptoId,
    swapFromAmount: sent,
    swapFromSymbol: fromCrypto.symbol,
    swapToAmount: received,
    swapToSymbol: toCrypto.symbol,
    swapReceive: received,
    providerId: providerId || undefined,
    providerName: resolvedProviderName || undefined,
    providerUrl: providerUrl || undefined,
    provider: resolvedProviderName || undefined,
    swapRealToHash: realTxTo?.hash ? String(realTxTo.hash).toLowerCase() : '',
    swapRealToTimestamp: hasRealToTimestamp ? realTxTo.timestamp : null,
    verified: !!(realTx?.hash && fromCryptoId === XMR_ID),
    timestampSynced: hasRealTimestamp && fromCryptoId === XMR_ID,
  };
  state.transactions.unshift(sourceTx);
  savePortfolio();
  if (fabricated && fromCryptoId === XMR_ID && !fabricated.verified && !fabricated.editedTxid) {
    enrichFabricatedTx(fromCryptoId, fabricated.txid);
  }
  return { txid, balance: next, received };
}

export function removeHolding(cryptoId) {
  const holding = getHolding(cryptoId);
  if (!holding) return;
  state.holdings = state.holdings.filter((item) => item.cryptoId !== cryptoId);
  state.transactions = state.transactions.filter((tx) => tx.cryptoId !== cryptoId);
  savePortfolio();
}

export function setRealHoldingAmount(cryptoId, amountStr) {
  const crypto = getCrypto(cryptoId);
  if (!crypto) return;
  let normalized;
  if (cryptoId === XMR_ID && state.realXmr) {
    // Saldo mostrado de XMR = saldo real on-chain + ajuste ficticio (123/321).
    const totalAtom = xmrAtom(amountStr) + xmrAtom(state.xmrFake);
    normalized = xmrFromAtom(totalAtom > 0n ? totalAtom : 0n);
  } else {
    normalized = normalizeAmount(amountStr, crypto.decimals);
  }
  let holding = getHolding(cryptoId);
  if (!holding) {
    state.holdings.push({
      cryptoId,
      amount: normalized,
      addedAt: Date.now(),
      updatedAt: Date.now(),
    });
  } else if (holding.amount !== normalized) {
    holding.amount = normalized;
    holding.updatedAt = Date.now();
  }
  savePortfolio();
}

export function clearPortfolio() {
  const prevXmr = getHolding(XMR_ID);
  let xmrAmount = '0';
  if (state.realXmr && prevXmr) {
    const realAtom = xmrAtom(prevXmr.amount) - xmrAtom(state.xmrFake);
    xmrAmount = xmrFromAtom(realAtom > 0n ? realAtom : 0n);
  }
  state.holdings = [{ cryptoId: XMR_ID, amount: xmrAmount, addedAt: Date.now(), updatedAt: Date.now() }];
  state.transactions = [];
  state.xmrFake = '0';
  state.silentFake = {};
  state.prices = {};
  state.lastPricesAt = null;
  state.pricesError = false;
  savePortfolio();
  refreshPrices();
}

// ---------------------------------------------------------------------------
// Precios
// ---------------------------------------------------------------------------

function loadPriceCache() {
  let cached = null;
  try {
    cached = readJSON(`${PRICES_KEY}${state.currency}`, null);
  } catch {}
  if (cached && cached.prices) {
    state.prices = cached.prices;
    state.pricesCurrency = state.currency;
    state.lastPricesAt = cached.ts || null;
  }
}

loadPriceCache();

function savePriceCache() {
  writeJSON(`${PRICES_KEY}${state.currency}`, {
    ts: state.lastPricesAt,
    prices: state.prices,
  });
}

function priceEntry(item, now) {
  return {
    price: item.price,
    change: {
      '1D': item.price_change_1d,
      '7D': item.price_change_7d,
      '14D': item.price_change_14d,
      '1M': item.price_change_1m,
      '1Y': item.price_change_1y,
    },
    updatedAt: now,
  };
}

let pricesRequest = null;

export function refreshPrices() {
  if (pricesRequest && pricesRequest.currency === state.currency) {
    return pricesRequest.promise;
  }
  const ids = [...new Set(state.holdings.map((item) => item.cryptoId))];
  if (!ids.length) {
    state.lastPricesAt = Date.now();
    state.loadingPrices = false;
    return Promise.resolve();
  }
  const currency = state.currency;
  state.loadingPrices = true;
  state.pricesError = false;
  const promise = (async () => {
    try {
      const data = await fetchPrices(ids, currency);
      if (currency !== state.currency) return;
      const now = Date.now();
      const next = {};
      // Conserva precios anteriores de monedas que sigan en cartera.
      for (const id of ids) {
        if (state.prices[id]) next[id] = state.prices[id];
      }
      for (const item of data) {
        if (ids.includes(item.cryptoId)) {
          next[item.cryptoId] = priceEntry(item, now);
        }
      }
      state.prices = next;
      state.pricesCurrency = currency;
      state.lastPricesAt = now;
      state.pricesError = false;
      savePriceCache();
    } catch (err) {
      console.warn('No se pudieron actualizar los precios:', err);
      if (currency === state.currency) {
        state.pricesError = true;
      }
    } finally {
      if (pricesRequest?.promise === promise) {
        pricesRequest = null;
        state.loadingPrices = false;
      }
    }
  })();
  pricesRequest = { currency, promise };
  return promise;
}

export function initPriceRefresh() {
  refreshPrices();
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      refreshPrices();
    }
  }, PRICE_REFRESH_INTERVAL);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const stale = !state.lastPricesAt || (Date.now() - state.lastPricesAt) > PRICE_REFRESH_INTERVAL;
      if (stale) refreshPrices();
    }
  });
}

const priceRequests = new Map();

export async function ensurePrice(cryptoId) {
  if (state.prices[cryptoId]?.price) return state.prices[cryptoId];
  if (priceRequests.has(cryptoId)) return priceRequests.get(cryptoId);
  const currency = state.currency;
  const request = (async () => {
    try {
      const data = await fetchPrices([cryptoId], currency);
      if (currency !== state.currency) return;
      const item = data.find((entry) => entry.cryptoId === cryptoId);
      if (item) {
        state.prices = {
          ...state.prices,
          [cryptoId]: priceEntry(item, Date.now()),
        };
        state.pricesCurrency = currency;
      }
      return state.prices[cryptoId];
    } catch (err) {
      console.warn('No se pudo obtener el precio:', err);
    } finally {
      priceRequests.delete(cryptoId);
    }
  })();
  priceRequests.set(cryptoId, request);
  return request;
}

const chartCache = new Map();

export async function getChartData(cryptoId, period, force = false) {
  const key = `${cryptoId}|${period}|${state.currency}`;
  const cached = chartCache.get(key);
  if (!force && cached && (Date.now() - cached.ts) < CHART_CACHE_TTL) {
    return cached.data;
  }
  const data = await fetchChart(cryptoId, period, state.currency);
  chartCache.set(key, { ts: Date.now(), data });
  return data;
}

// ---------------------------------------------------------------------------
// Datos derivados (misma forma que usa la UI original de CoinSpace)
// ---------------------------------------------------------------------------

export const cryptos = computed(() => {
  const result = [];
  for (const holding of state.holdings) {
    const crypto = getCrypto(holding.cryptoId);
    if (!crypto) continue;
    const platform = getPlatform(crypto);
    const amount = Amount.fromString(holding.amount, crypto.decimals);
    const priceInfo = state.prices[holding.cryptoId];
    const market = priceInfo?.price
      ? { price: priceInfo.price, change: priceInfo.change || {} }
      : undefined;
    const balanceFiat = market ? Number(cryptoToFiat(amount, market.price)) : 0;
    const balanceRound = market
      ? `${roundCrypto(amount, market.price)} ${crypto.symbol}`
      : `${formatCryptoAmount(holding.amount, crypto.decimals)} ${crypto.symbol}`;
    result.push({
      crypto,
      platform,
      holding,
      balance: amount,
      balanceRound,
      balanceFiat,
      rank: crypto.meta?.rank ?? Infinity,
      title: crypto.symbol,
      subtitle: cryptoSubtitle({ crypto, platform }),
      market,
    });
  }
  result.sort((a, b) => {
    if (a.balanceFiat > b.balanceFiat) return -1;
    if (a.balanceFiat < b.balanceFiat) return 1;
    if (a.balance.value > b.balance.value) return -1;
    if (a.balance.value < b.balance.value) return 1;
    if (a.rank < b.rank) return -1;
    if (a.rank > b.rank) return 1;
    return a.crypto.symbol.localeCompare(b.crypto.symbol);
  });
  return result;
});

export const currentWallet = computed(() => {
  if (!state.currentCryptoId) return undefined;
  const crypto = getCrypto(state.currentCryptoId);
  if (!crypto) return undefined;
  const holding = getHolding(state.currentCryptoId);
  const amount = holding
    ? Amount.fromString(holding.amount, crypto.decimals)
    : new Amount(0n, crypto.decimals);
  return {
    crypto,
    platform: getPlatform(crypto),
    balance: amount,
    holding,
  };
});

export const account = {
  cards: { isEnabled: false },
  siteUrl: 'https://coin.space/',
  getBaseURL(service) {
    return PRICE_BASE;
  },
  toggleHiddenBalance,
  unknownError() {
    return i18n.global.t('Something went wrong');
  },
  tokensByPlatform() {
    return [];
  },
  version: APP_VERSION,
};
