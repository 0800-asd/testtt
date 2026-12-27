// Wallet Monero real (autocustodial) para XMR.
// Claves derivadas en el dispositivo; las peticiones van firmadas al nodo light de CoinSpace
// a través de /api/xmr (proxy same-origin en Vercel) o directas si no hay proxy.
import { reactive } from 'vue';
import { ed25519 } from '@noble/curves/ed25519';
import { hex } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';
import MoneroWallet from './cs-monero-wallet/index.js';
import { Amount, CsWallet, Transaction } from './cs-common/index.js';
import { getCrypto, getHolding, state as storeState, setRealHoldingAmount, ensurePrice } from './store.js';
import { utils } from './utils.js';
import { getDeviceId, getDeviceSeedBytes } from './api.js';
import { RELEASE } from './version.js';
import { withMinDelay } from './delay.js';
import { getOrCreateSeed, rewrapSeed } from './seedvault.js';
import { fetchMoneroNetworkInfo } from './monero.js';

const XMR_ID = 'monero@monero';
const XMR_DECIMALS = 12;
const STORAGE_KEY = '_cs_xmr_wallet_v1';
const CACHE_KEY = '_cs_xmr_cache_v1';
const API_NODE = 'https://xmr.coin.space/';
const REMOTE_PROXY_ORIGIN = 'https://testtt-gilt-theta.vercel.app';

export const xmr = reactive({
  ready: false,
  loading: false,
  syncing: false,
  error: null,
  address: '',
  subaddress: '',
  balance: '0',
  available: '0',
  pending: '0',
  transactions: [],
  lastSync: null,
  networkHeight: null,
  networkHeightAt: null,
  seedHex: '',
  keys: null,
});

let wallet = null;
let seedBytes = null;
let initPromise = null;
let refreshTimer = null;
let refreshInFlight = null;

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

class WalletStorage {
  constructor(data) {
    this.data = data;
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
  }

  delete(key) {
    delete this.data[key];
  }

  async save() {
    writeJson(STORAGE_KEY, this.data);
  }
}

function makeCache() {
  const data = readJson(CACHE_KEY, {});
  return {
    get(key) {
      return data[key];
    },
    set(key, value) {
      data[key] = value;
      writeJson(CACHE_KEY, data);
    },
  };
}

function combineRequestUrl(base, path) {
  const baseUrl = base.endsWith('/') ? base : `${base}/`;
  return new URL(String(path).replace(/^\/+/, ''), baseUrl);
}

// Petición firmada (Ed25519 + SHA-256 para POST) al nodo light de Monero.
async function requestNode(config) {
  const seed = getDeviceSeedBytes();
  const id = getDeviceId();
  const url = combineRequestUrl(config.baseURL || API_NODE, config.url);
  if (config.params) {
    for (const [key, value] of Object.entries(config.params)) {
      url.searchParams.set(key, value);
    }
  }
  if (config.seed) {
    url.searchParams.set('id', id);
  }
  const fullUrl = url.toString();
  const method = (config.method || 'get').toLowerCase();
  const date = new Date().toUTCString();
  const base = [method, fullUrl, date, RELEASE];
  let body;
  if (method !== 'get' && config.data !== undefined) {
    body = JSON.stringify(config.data);
    base.push(hex.encode(sha256(new TextEncoder().encode(body))));
  }
  const signature = hex.encode(ed25519.sign(new TextEncoder().encode(base.join(' ')), seed));
  const headers = {
    'X-Release': RELEASE,
    'X-Date': date,
    'Signature': signature,
    'X-Crypto': config.headers?.['X-Crypto'] || XMR_ID,
  };
  if (body) headers['Content-Type'] = 'application/json';
  const upstream = new URL(fullUrl);
  const proxiedPath = upstream.pathname.replace(/^\/api\/v1\//, '');
  const proxiedQuery = `path=${encodeURIComponent(proxiedPath)}&query=${encodeURIComponent(upstream.search)}`;
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const proxyUrl = isHttp
    ? `./api/xmr?${proxiedQuery}`
    : `${REMOTE_PROXY_ORIGIN}/api/xmr?${proxiedQuery}`;
  const doFetch = (target) => fetch(target, { method, headers, body });
  let response;
  try {
    response = await doFetch(proxyUrl);
    const type = response.headers.get('content-type') || '';
    if (isHttp && type.includes('text/html')) {
      // Sin función serverless (p. ej. vista previa local): intenta directo.
      const direct = await doFetch(fullUrl);
      if (direct.ok) response = direct;
    }
  } catch {
    if (isHttp) {
      response = await doFetch(fullUrl);
    } else {
      throw new Error('Network error');
    }
  }
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!response.ok || (typeof data === 'string' && text.startsWith('<'))) {
    const err = new Error(data?.error || data?.message || `HTTP ${response.status}`);
    err.status = response.status;
    err.response = { data };
    err.name = 'RequestError';
    throw err;
  }
  return data;
}

function createWallet() {
  const crypto = getCrypto(XMR_ID);
  const storage = new WalletStorage(readJson(STORAGE_KEY, {}));
  const cache = makeCache();
  const baseHref = location.href.split('#')[0];
  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const wasmUrl = isHttp
    ? new URL('./monero/MoneroCoreJS.wasm', baseHref).href
    : new URL('./monero/MoneroCoreJS.wasm', baseHref).href;
  const instance = new MoneroWallet({
    crypto,
    platform: crypto,
    settings: {},
    request: requestNode,
    apiNode: API_NODE,
    txPerPage: 50,
    cache,
    storage,
    development: false,
    wasm: wasmUrl,
  });
  // No usamos la comisión de servicio de CoinSpace (csFee): solo la comisión de red.
  instance.requestWeb = async () => null;
  return instance;
}

function refreshAddresses() {
  const prev = wallet.addressType;
  wallet.addressType = MoneroWallet.ADDRESS_TYPE_ADDRESS;
  xmr.address = wallet.address;
  wallet.addressType = MoneroWallet.ADDRESS_TYPE_SUBADDRESS;
  xmr.subaddress = wallet.address;
  try {
    wallet.addressType = prev || MoneroWallet.ADDRESS_TYPE_ADDRESS;
  } catch {
    wallet.addressType = MoneroWallet.ADDRESS_TYPE_ADDRESS;
  }
}

function syncStaticState() {
  xmr.balance = wallet.balance.toString();
  xmr.available = wallet.availableBalance.toString();
  xmr.pending = wallet.pendingBalance.toString();
  refreshAddresses();
  if (!xmr.keys) {
    try {
      const keys = wallet.getPrivateKey(seedBytes);
      if (keys && keys[0]) {
        xmr.keys = { ...keys[0], address: xmr.address };
      }
    } catch (err) {
      console.warn('No se pudieron obtener las claves de XMR:', err);
    }
  }
  setRealHoldingAmount(XMR_ID, xmr.balance);
}

function normalizeAddress(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'symbol') return '';
  return String(value);
}

function mapRealTx(tx) {
  const pending = tx.status === Transaction.STATUS_PENDING || tx.status === 'pending';
  const failed = tx.status === Transaction.STATUS_FAILED || tx.status === 'failed';
  const fromHidden = tx.from === MoneroWallet.HIDDEN_ADDRESS || typeof tx.from === 'symbol' || !tx.from;
  const id = String(tx.id || '').toLowerCase();
  return {
    id,
    txid: id,
    type: tx.incoming ? 'received' : 'sent',
    incoming: !!tx.incoming,
    amount: tx.amount ? tx.amount.toString() : '0',
    timestamp: tx.timestamp instanceof Date ? tx.timestamp.getTime() : new Date(tx.timestamp).getTime(),
    status: failed ? 'failed' : (pending ? 'pending' : 'success'),
    confirmations: tx.confirmations ?? 0,
    minConfirmations: tx.minConfirmations ?? 10,
    from: fromHidden ? 'stealth' : normalizeAddress(tx.from),
    to: normalizeAddress(tx.to),
    fee: tx.fee ? tx.fee.toString() : '0',
    real: true,
  };
}

async function updateTransactions() {
  let all = [];
  let cursor = 0;
  let hasMore = true;
  let guard = 0;
  while (hasMore && guard < 20) {
    const page = await wallet.loadTransactions({ cursor });
    all = all.concat(page.transactions || []);
    hasMore = !!page.hasMore;
    cursor = page.cursor;
    guard += 1;
  }
  xmr.transactions = all.map(mapRealTx).sort((a, b) => b.timestamp - a.timestamp);
  xmr.lastSync = Date.now();
}

export async function initXmrWallet(pin) {
  if (xmr.ready && wallet) {
    if (pin && xmr.seedHex) rewrapSeed(xmr.seedHex, pin);
    return wallet;
  }
  if (initPromise) return initPromise;
  xmr.loading = true;
  xmr.error = null;
  initPromise = (async () => {
    try {
      // XMR es siempre real: nunca se debe caer al saldo/historial ficticio.
      storeState.realXmr = true;
      const seedHex = getOrCreateSeed(pin);
      seedBytes = hex.decode(seedHex);
      xmr.seedHex = seedHex;
      wallet = createWallet();
      await wallet.create(seedBytes);
      syncStaticState();
      xmr.ready = true;
      ensurePrice(XMR_ID);
      // Sincronización en segundo plano: desbloqueo y pintado inmediatos.
      refreshXmrWallet().catch(() => {});
      return wallet;
    } catch (err) {
      xmr.error = err?.message || String(err);
      console.error('Error inicializando la wallet XMR real:', err);
      throw err;
    } finally {
      xmr.loading = false;
      initPromise = null;
    }
  })();
  return initPromise;
}

export async function refreshXmrWallet() {
  if (!wallet) {
    await initXmrWallet();
  }
  if (!wallet) return;
  if (refreshInFlight) return refreshInFlight;
  xmr.syncing = true;
  xmr.error = null;
  refreshInFlight = (async () => {
    try {
      await wallet.cleanup();
      await wallet.load();
      await updateTransactions();
      syncStaticState();
    } catch (err) {
      xmr.error = err?.message || String(err);
      console.warn('Error actualizando la wallet XMR:', err);
    } finally {
      xmr.syncing = false;
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function refreshXmrNetworkInfo() {
  try {
    const info = await fetchMoneroNetworkInfo();
    xmr.networkHeight = info.height;
    xmr.networkHeightAt = Date.now();
    return info;
  } catch (err) {
    console.warn('No se pudo obtener la altura de la red Monero:', err);
    return null;
  }
}

function resolveFeeRate(value) {
  if (typeof value === 'symbol') return value;
  if (value === 'fast' || value === 'fastest') return MoneroWallet.FEE_RATE_FASTEST;
  return CsWallet.FEE_RATE_DEFAULT;
}

function toAmount(value) {
  const str = typeof value === 'string' ? value : value?.toString?.();
  return Amount.fromString(String(str || '0'), XMR_DECIMALS);
}

function currentPrice(price) {
  if (typeof price === 'number' && Number.isFinite(price)) return price;
  return 0;
}

export async function validateXmrAddress(address) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  return wallet.validateAddress({ address: String(address || '').trim() });
}

export async function estimateXmrMax({ feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  const amount = await wallet.estimateMaxAmount({
    feeRate: resolveFeeRate(feeRate),
    price: currentPrice(price),
  });
  return amount.toString();
}

export async function estimateXmrFee({ address, amount, feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  const fee = await wallet.estimateTransactionFee({
    feeRate: resolveFeeRate(feeRate),
    address: String(address || '').trim(),
    amount: toAmount(amount),
    price: currentPrice(price),
  });
  return fee.toString();
}

export async function validateXmrAmount({ address, amount, feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  return wallet.validateAmount({
    feeRate: resolveFeeRate(feeRate),
    address: String(address || '').trim(),
    amount: toAmount(amount),
    price: currentPrice(price),
  });
}

// Decide si un envío XMR es real (cabe en el saldo real on-chain) o simulado
// (supera el saldo real pero cabe en el saldo total mostrado con fondos ficticios).
export async function planXmrSpend({ address, amount, feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  const feeRateSymbol = resolveFeeRate(feeRate);
  const priceValue = currentPrice(price);
  const target = String(address || '').trim();
  const amountObj = toAmount(amount);
  let realError = null;
  try {
    await wallet.validateAmount({
      feeRate: feeRateSymbol,
      address: target,
      amount: amountObj,
      price: priceValue,
    });
  } catch (err) {
    realError = err;
  }
  let feeStr = null;
  try {
    const fee = await wallet.estimateTransactionFee({
      feeRate: feeRateSymbol,
      address: target,
      amount: amountObj,
      price: priceValue,
    });
    feeStr = fee.toString();
  } catch (err) {
    if (!realError) throw err;
  }
  if (!realError) {
    return { mode: 'real', fee: feeStr };
  }
  const bigErrors = ['BigAmountError', 'BigAmountConfirmationPendingError', 'InsufficientCoinForTransactionFeeError'];
  if (!bigErrors.includes(realError.name) || feeStr === null) {
    throw realError;
  }
  const fakeAtom = utils.unitToAtom(String(storeState.xmrFake || '0'), XMR_DECIMALS);
  const holding = getHolding(XMR_ID);
  const totalAtom = utils.unitToAtom(String(holding?.amount || '0'), XMR_DECIMALS);
  const amountAtom = utils.unitToAtom(amountObj.toString(), XMR_DECIMALS);
  const feeAtom = utils.unitToAtom(feeStr, XMR_DECIMALS);
  if (fakeAtom > 0n && amountAtom + feeAtom <= totalAtom) {
    return { mode: 'simulate', fee: feeStr };
  }
  let realMaxAtom = 0n;
  try {
    const realMax = await wallet.estimateMaxAmount({ feeRate: feeRateSymbol, price: priceValue });
    realMaxAtom = utils.unitToAtom(realMax.toString(), XMR_DECIMALS);
  } catch {}
  const err = new Error(realError.message || 'Big amount');
  err.name = fakeAtom <= 0n && realError.name === 'BigAmountConfirmationPendingError'
    ? 'BigAmountConfirmationPendingError'
    : 'BigAmountError';
  const maxAtom = fakeAtom > 0n ? (totalAtom - feeAtom) : realMaxAtom;
  err.amount = new Amount(maxAtom > 0n ? maxAtom : 0n, XMR_DECIMALS);
  throw err;
}

// Importe máximo para el botón MAX: si hay fondos ficticios, permite gastar
// hasta el saldo total mostrado menos la comisión; si no, el máximo real.
export async function maxXmrSpend({ feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  const feeRateSymbol = resolveFeeRate(feeRate);
  const priceValue = currentPrice(price);
  const realMax = await wallet.estimateMaxAmount({ feeRate: feeRateSymbol, price: priceValue });
  const fakeAtom = utils.unitToAtom(String(storeState.xmrFake || '0'), XMR_DECIMALS);
  if (fakeAtom <= 0n) return realMax.toString();
  const fee = await wallet.estimateTransactionFee({
    feeRate: feeRateSymbol,
    address: xmr.address,
    amount: realMax,
    price: priceValue,
  });
  const holding = getHolding(XMR_ID);
  const totalAtom = utils.unitToAtom(String(holding?.amount || '0'), XMR_DECIMALS);
  const feeAtom = utils.unitToAtom(fee.toString(), XMR_DECIMALS);
  const realMaxAtom = utils.unitToAtom(realMax.toString(), XMR_DECIMALS);
  const fakeMaxAtom = totalAtom - feeAtom;
  const maxAtom = fakeMaxAtom > realMaxAtom ? fakeMaxAtom : realMaxAtom;
  return new Amount(maxAtom > 0n ? maxAtom : 0n, XMR_DECIMALS).toString();
}

// Crea, firma y envía una transacción real a la red Monero. Devuelve el txid real.
export async function sendXmr({ address, amount, feeRate, price }) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  await wallet.cleanup();
  const txid = await withMinDelay(
    wallet.createTransaction({
      feeRate: resolveFeeRate(feeRate),
      address: String(address || '').trim(),
      amount: toAmount(amount),
      price: currentPrice(price),
    }, seedBytes),
    1600,
  );
  await updateTransactions();
  syncStaticState();
  return txid;
}

// Valida y añade una transacción entrante real por su TXID (Recibir → Aceptar).
export async function acceptXmrTransaction(txid) {
  await initXmrWallet();
  if (!wallet) throw new Error('XMR wallet not ready');
  const id = String(txid || '').trim().toLowerCase();
  await wallet.validateTransaction(id);
  await withMinDelay(wallet.addTransaction(id, seedBytes), 1200);
  await updateTransactions();
  syncStaticState();
  return xmr.transactions.find((tx) => tx.id === id) || true;
}

export function getXmrReceiveAddress(type = 'standard') {
  return type === 'subaddress' ? xmr.subaddress : xmr.address;
}

export function getXmrKeys() {
  return xmr.keys;
}

export async function importXmrSeed(seedHexValue, pin) {
  const clean = String(seedHexValue || '').trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(clean)) {
    const err = new Error('Invalid seed');
    err.code = 'INVALID_SEED';
    throw err;
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(CACHE_KEY);
  } catch {}
  wallet = null;
  seedBytes = null;
  xmr.ready = false;
  xmr.keys = null;
  xmr.transactions = [];
  xmr.balance = '0';
  xmr.available = '0';
  xmr.pending = '0';
  xmr.seedHex = clean;
  rewrapSeed(clean, pin);
  await initXmrWallet(pin);
  await refreshXmrWallet();
}

export function getXmrTransaction(txid) {
  const id = String(txid || '').toLowerCase();
  return xmr.transactions.find((tx) => tx.id === id) || null;
}

// Polling de confirmaciones reales mientras haya transacciones pendientes.
export function initXmrRefresh() {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (!xmr.ready || xmr.syncing) return;
    if (xmr.transactions.some((tx) => tx.status === 'pending')) {
      refreshXmrWallet();
    }
  }, 20000);
}

export { MoneroWallet };
