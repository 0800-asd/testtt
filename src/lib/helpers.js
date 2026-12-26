import { isRef, unref } from 'vue';
import { utils } from './utils.js';
import Amount from './Amount.js';

export function cryptoSubtitle(wallet) {
  const list = [wallet.crypto.name];
  if (wallet.crypto.type === 'token' && wallet.platform) {
    list.push(wallet.platform.name);
  }
  return list.join('\xa0• ');
}

export function cryptoSubtitleWithSymbol(wallet) {
  const list = [wallet.crypto.symbol];
  if (wallet.crypto.type === 'token' && wallet.platform) {
    list.push(wallet.platform.name);
  }
  return list.join('\xa0• ');
}

export function safeOpen(url) {
  const win = window.open(url, '_blank', 'noopener');
  if (win) {
    win.opener = null;
  }
  return false;
}

export function cryptoToFiat(amount, price, decimals) {
  return utils.atomToFiat(amount.value, price, decimals || amount.decimals);
}

export function fiatToCrypto(fiat, price, decimal) {
  const value = utils.fiatToAtom(fiat, price, decimal);
  return new Amount(value, decimal);
}

export function roundCrypto(amount, price) {
  return utils.atomToRoundUnit(amount.value, amount.decimals, price);
}

export function measureText(text) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = '16px sans-serif';
  return ctx.measureText(text);
}

export function defineAppProperty(app, property, value) {
  Object.defineProperty(app.config.globalProperties, property, {
    enumerable: true,
    configurable: true,
    ...isRef(value) ? { get: () => unref(value) } : { value },
  });
}

export function formatCryptoAmount(amount, decimals) {
  // Formatea una cantidad decimal (string) sin ceros sobrantes.
  const str = String(amount ?? '').trim();
  if (!str || !/^\d*\.?\d*$/.test(str)) return '0';
  const [int = '0', frac = ''] = str.split('.');
  const integer = int.replace(/^0+(?=\d)/, '') || '0';
  const fraction = frac.slice(0, decimals ?? frac.length).replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer;
}

export function isValidEmail(email) {
  return /^[^@]+@\w+(\.\w+)+\w$/.test(email);
}

export function isValidUsername(username) {
  return /^[a-z0-9-]{1,63}$/.test(username);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function truncateDecimals(value, decimals) {
  if (value === '' || value === undefined || value === null) return '';
  const str = String(value).replace(',', '.');
  if (!str.includes('.')) return str;
  const [int, frac] = str.split('.');
  return `${int}.${frac.slice(0, decimals)}`;
}
