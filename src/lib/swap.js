// Integración con la API de swap de CoinSpace (swap.coin.space) a través del proxy /api/swap.
// Usa los mismos proveedores y estimaciones reales que la app original; la ejecución
// del intercambio se refleja en la cartera local (monedas ficticias + XMR híbrido).
import { ed25519 } from '@noble/curves/ed25519';
import { hex } from '@scure/base';
import Amount from './Amount.js';
import { getDeviceSeedBytes } from './api.js';
import { RELEASE } from './version.js';
import { state } from './store.js';
import { xmr, estimateXmrFee } from './xmr-wallet.js';

const SWAP_BASE = 'https://swap.coin.space/';
const REMOTE_PROXY_ORIGIN = 'https://testtt-gilt-theta.vercel.app';

// Información de proveedores (misma que devuelve swap.coin.space/api/v1/providers).
export const SWAP_PROVIDERS = {
  changelly: {
    id: 'changelly',
    name: 'Changelly',
    url: 'https://changelly.com/?ref_id=1c6e7ce0484f',
    logo: { light: './providers/changelly.svg', dark: './providers/changelly-dark.svg' },
  },
  changenow: {
    id: 'changenow',
    name: 'ChangeNOW',
    url: 'https://changenow.app.link/referral?link_id=bd7d261ef7cf0b',
    logo: { light: './providers/changenow.svg', dark: './providers/changenow-dark.svg' },
  },
  changehero: {
    id: 'changehero',
    name: 'ChangeHero',
    url: 'https://changehero.io/?ref=fff2538d4c414c6a91aa4d8278086545',
    logo: { light: './providers/changehero.svg', dark: './providers/changehero-dark.svg' },
  },
  letsexchange: {
    id: 'letsexchange',
    name: 'LetsExchange',
    url: 'https://letsexchange.io/?ref_id=o84AifWlQ4xycJv3',
    logo: { light: './providers/letsexchange.svg', dark: './providers/letsexchange-dark.svg' },
  },
  whynot: {
    id: 'whynot',
    name: 'WhyNot',
    url: 'https://whynot.exchange/?ref_id=o84AifWlQ4xycJv3',
    logo: { light: './providers/whynot.svg', dark: './providers/whynot-dark.svg' },
  },
  fswap: {
    id: 'fswap',
    name: 'Fswap',
    url: 'https://fswap.io/?r_id=coinwallet',
    logo: { light: './providers/fswap.svg', dark: './providers/fswap-dark.svg' },
  },
};

export function getProviderInfo(id) {
  const info = SWAP_PROVIDERS[id];
  if (info) return info;
  return {
    id,
    name: id ? id.charAt(0).toUpperCase() + id.slice(1) : '',
    url: '',
    logo: { light: '', dark: '' },
  };
}

function isHttpProtocol() {
  return location.protocol === 'http:' || location.protocol === 'https:';
}

async function signedSwapGet(path, params = {}) {
  const seed = getDeviceSeedBytes();
  const id = hex.encode(ed25519.getPublicKey(seed));
  const url = new URL(path, SWAP_BASE);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set('id', id);
  const fullUrl = url.toString();
  const date = new Date().toUTCString();
  const base = ['get', fullUrl, date, RELEASE].join(' ');
  const signature = hex.encode(ed25519.sign(new TextEncoder().encode(base), seed));
  const upstream = new URL(fullUrl);
  const proxiedPath = upstream.pathname.replace(/^\/api\/v1\//, '');
  const proxiedQuery = `path=${encodeURIComponent(proxiedPath)}&query=${encodeURIComponent(upstream.search)}`;
  const proxyUrl = isHttpProtocol()
    ? `./api/swap?${proxiedQuery}`
    : `${REMOTE_PROXY_ORIGIN}/api/swap?${proxiedQuery}`;
  const response = await fetch(proxyUrl, {
    headers: {
      'X-Release': RELEASE,
      'X-Date': date,
      Signature: signature,
    },
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const err = new Error(data?.error || data?.message || `HTTP ${response.status}`);
    err.name = 'SwapRequestError';
    err.status = response.status;
    throw err;
  }
  return data;
}

function normalizeUnits(raw, decimals) {
  const str = String(raw ?? '').trim();
  if (!str) return '0';
  try {
    return Amount.fromString(str, decimals).toString();
  } catch {
    return str;
  }
}

// Devuelve las estimaciones reales de los proveedores para un par y cantidad.
export async function estimateSwap({ fromCryptoId, toCryptoId, amount, fromDecimals, toDecimals }) {
  let data;
  try {
    data = await signedSwapGet('api/v1/estimate', {
      from: fromCryptoId,
      to: toCryptoId,
      amount,
    });
  } catch (err) {
    throw err;
  }
  if (!Array.isArray(data)) {
    const code = data?.error;
    if (code === 'SmallAmountError') {
      const err = new Error('Value is too small');
      err.name = 'SwapSmallAmountError';
      err.amount = normalizeUnits(data.amount, fromDecimals);
      throw err;
    }
    if (code === 'BigAmountError') {
      const err = new Error('Value is too big');
      err.name = 'SwapBigAmountError';
      err.amount = normalizeUnits(data.amount, fromDecimals);
      throw err;
    }
    if (code === 'AmountError') {
      const err = new Error('Invalid amount');
      err.name = 'SwapInvalidAmountError';
      throw err;
    }
    const err = new Error(code || 'Swap unavailable');
    err.name = 'SwapUnavailableError';
    throw err;
  }
  const list = data
    .filter((item) => item && SWAP_PROVIDERS[item.provider])
    .map((item) => ({
      provider: item.provider,
      result: normalizeUnits(item.result, toDecimals),
      extraId: !!item.extraId,
      refundExtraId: !!item.refundExtraId,
    }));
  if (!list.length) {
    const err = new Error('There are currently no providers available');
    err.name = 'SwapUnavailableError';
    throw err;
  }
  return list;
}

let xmrFeeCache = null;
let xmrFeeCacheAt = 0;

// Comisión de red aproximada que se muestra y descuenta en el swap.
export async function getSwapFee({ crypto, platform, amount, price }) {
  if (crypto?._id === 'monero@monero' && state.realXmr) {
    if (xmrFeeCache && (Date.now() - xmrFeeCacheAt) < 60000) {
      return { fee: xmrFeeCache, symbol: 'XMR' };
    }
    try {
      const fee = await estimateXmrFee({
        address: xmr.address,
        amount: amount || '0.001',
        feeRate: 'default',
        price,
      });
      if (fee) {
        xmrFeeCache = fee;
        xmrFeeCacheAt = Date.now();
        return { fee, symbol: 'XMR' };
      }
    } catch (err) {
      console.warn('No se pudo estimar la comisión XMR para el swap:', err);
    }
    return { fee: xmrFeeCache || '0.00003268', symbol: 'XMR' };
  }
  const symbol = platform?.symbol || crypto?.symbol || '';
  let fee = '0.00001234';
  if (crypto?.type === 'token') {
    fee = symbol === 'ETH' ? '0.00042' : '0.00001234';
  }
  return { fee, symbol };
}
