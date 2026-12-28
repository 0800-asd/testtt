import { base58, base58check, base32nopad, base64url, bech32 } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';
import { keccak_256 } from '@noble/hashes/sha3';

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const RIPPLE_BASE58 = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
const HEX = '0123456789abcdef';
const CASHADDR_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const CASHADDR_GENERATORS = [
  0x98f2bc8e61n,
  0x79b76d99e2n,
  0xf33e5fb3c4n,
  0xae2eabe2a8n,
  0x1e4f43e470n,
];

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function fromAlphabet(bytes, alphabet) {
  let result = '';
  for (const byte of bytes) {
    result += alphabet[byte % alphabet.length];
  }
  return result;
}

function randomString(length, alphabet) {
  return fromAlphabet(randomBytes(length), alphabet);
}

function getPlatform(cryptoId) {
  const platform = String(cryptoId || '').split('@')[1] || '';
  return platform.split(':')[0];
}

function toHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function crc16xmodem(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xffff) : ((crc << 1) & 0xffff);
    }
  }
  return crc & 0xffff;
}

// CashAddr-style bech32 con checksum BCH de 40 bits (Bitcoin Cash, Kaspa).
function cashaddrPolymod(values) {
  let c = 1n;
  for (const value of values) {
    const c0 = c >> 35n;
    c = ((c & 0x07ffffffffn) << 5n) ^ BigInt(value);
    for (let i = 0; i < CASHADDR_GENERATORS.length; i += 1) {
      if ((c0 >> BigInt(i)) & 1n) c ^= CASHADDR_GENERATORS[i];
    }
  }
  return c ^ 1n;
}

function encodeCashAddress(prefix, payloadBytes) {
  const words = bech32.toWords(payloadBytes);
  const prefixWords = [...prefix].map((char) => char.charCodeAt(0) & 31).concat([0]);
  const checksum = cashaddrPolymod([...prefixWords, ...words, 0, 0, 0, 0, 0, 0, 0, 0]);
  const checksumWords = [];
  for (let i = 0; i < 8; i += 1) {
    checksumWords.push(Number((checksum >> BigInt(5 * (7 - i))) & 31n));
  }
  return `${prefix}:${[...words, ...checksumWords].map((word) => CASHADDR_CHARSET[word]).join('')}`;
}

function rippleBase58Check(payload) {
  const hash = sha256(sha256(payload));
  const bytes = new Uint8Array(payload.length + 4);
  bytes.set(payload);
  bytes.set(hash.slice(0, 4), payload.length);
  let num = 0n;
  for (const byte of bytes) num = (num << 8n) | BigInt(byte);
  let result = '';
  while (num > 0n) {
    result = RIPPLE_BASE58[Number(num % 58n)] + result;
    num /= 58n;
  }
  for (let i = 0; i < bytes.length && bytes[i] === 0; i += 1) {
    result = RIPPLE_BASE58[0] + result;
  }
  return result;
}

function encodeEvmAddress() {
  const lower = toHex(randomBytes(20));
  const hash = toHex(keccak_256(new TextEncoder().encode(lower)));
  let result = '0x';
  for (let i = 0; i < 40; i += 1) {
    const char = lower[i];
    if (/[a-f]/.test(char) && parseInt(hash[i], 16) >= 8) {
      result += char.toUpperCase();
    } else {
      result += char;
    }
  }
  return result;
}

function encodeStellarAddress() {
  const payload = new Uint8Array(33);
  payload[0] = 6 << 3; // G account
  payload.set(randomBytes(32), 1);
  const crc = crc16xmodem(payload);
  const full = new Uint8Array(35);
  full.set(payload);
  full[33] = crc & 0xff;
  full[34] = (crc >> 8) & 0xff;
  return base32nopad.encode(full).toUpperCase();
}

function encodeTonAddress() {
  const data = new Uint8Array(34);
  data[0] = 0x51; // non-bounceable user-friendly
  data[1] = 0; // workchain
  data.set(randomBytes(32), 2);
  const crc = crc16xmodem(data);
  const full = new Uint8Array(36);
  full.set(data);
  full[34] = (crc >> 8) & 0xff;
  full[35] = crc & 0xff;
  return base64url.encode(full);
}

const EVM_PLATFORMS = new Set([
  'ethereum',
  'arbitrum',
  'base',
  'optimism',
  'binance-smart-chain',
  'avalanche-c-chain',
  'ethereum-classic',
  'polygon',
  'sonic',
  'fantom',
  'linea',
  'blast',
  'scroll',
  'celo',
  'conflux',
  'cronos',
  'flare',
  'harmony',
  'iotex',
  'kava',
  'mantle',
  'monad',
  'plasma',
  'robinhood',
  'sei',
  'uniswap',
  'worldcoin',
  'xdc-network',
]);

export function generateAddress(cryptoId, type = 'standard') {
  if (cryptoId === 'monero@monero') {
    const prefix = type === 'subaddress' ? '8' : '4';
    return prefix + randomString(94, BASE58);
  }
  const platform = getPlatform(cryptoId);
  if (platform === 'bitcoin') {
    return bech32.encode('bc', [0, ...bech32.toWords(randomBytes(20))], 1023);
  }
  if (platform === 'litecoin') {
    return bech32.encode('ltc', [0, ...bech32.toWords(randomBytes(20))], 1023);
  }
  if (platform === 'bitcoin-cash') {
    return encodeCashAddress('bitcoincash', new Uint8Array([0, ...randomBytes(20)]));
  }
  if (EVM_PLATFORMS.has(platform)) {
    return encodeEvmAddress();
  }
  if (platform === 'ripple') {
    return rippleBase58Check(new Uint8Array([0x00, ...randomBytes(20)]));
  }
  if (platform === 'dogecoin') {
    return base58check(sha256).encode(new Uint8Array([0x1e, ...randomBytes(20)]));
  }
  if (platform === 'dash') {
    return base58check(sha256).encode(new Uint8Array([0x4c, ...randomBytes(20)]));
  }
  if (platform === 'zcash') {
    return base58check(sha256).encode(new Uint8Array([0x1c, 0xb8, ...randomBytes(20)]));
  }
  if (platform === 'tron') {
    return base58check(sha256).encode(new Uint8Array([0x41, ...randomBytes(20)]));
  }
  if (platform === 'stellar') {
    return encodeStellarAddress();
  }
  if (platform === 'cardano') {
    const bytes = new Uint8Array(57);
    bytes[0] = 0x01;
    bytes.set(randomBytes(56), 1);
    return bech32.encode('addr', bech32.toWords(bytes), 1023);
  }
  if (platform === 'solana') {
    return base58.encode(randomBytes(32));
  }
  if (platform === 'sui') {
    return `0x${toHex(randomBytes(32))}`;
  }
  if (platform === 'toncoin') {
    return encodeTonAddress();
  }
  if (platform === 'kaspa') {
    return encodeCashAddress('kaspa', new Uint8Array([0, ...randomBytes(32)]));
  }
  return randomString(42, BASE58);
}

function getStored(key, generator) {
  let value = null;
  try {
    value = localStorage.getItem(key);
  } catch {}
  if (!value) {
    value = generator();
    try {
      localStorage.setItem(key, value);
    } catch {}
  }
  return value;
}

export function getAddressTypes(cryptoId) {
  if (cryptoId === 'monero@monero') {
    return [
      { value: 'standard', label: 'Standard', prefix: '4' },
      { value: 'subaddress', label: 'Subaddress', prefix: '8' },
    ];
  }
  return [{ value: 'standard', label: 'Standard' }];
}

export function getReceiveAddress(cryptoId, type = 'standard') {
  return getStored(`_cs_addr_${cryptoId}_${type}`, () => generateAddress(cryptoId, type));
}

export function newTxId(cryptoId) {
  const platform = getPlatform(cryptoId);
  if (platform === 'solana') {
    return base58.encode(randomBytes(64));
  }
  if (platform === 'toncoin') {
    return base64url.encode(randomBytes(32));
  }
  if (platform === 'sui') {
    return base58.encode(randomBytes(32));
  }
  return randomString(64, HEX);
}

export function newShortId() {
  return `${Date.now().toString(36)}-${randomString(12, HEX)}`;
}

const ADDR_VERSION_KEY = '_cs_addr_version';
const ADDR_VERSION = '2';

// Migración one-time: convierte direcciones ficticias guardadas (sin checksum)
// a formatos válidos y actualiza las referencias en el historial ficticio.
export function migrateAddresses(cryptos, transactions, holdings = []) {
  let current = null;
  try {
    current = localStorage.getItem(ADDR_VERSION_KEY);
  } catch {}
  if (current === ADDR_VERSION) return false;
  const standardMap = new Map();
  const fromMap = new Map();
  const ids = new Set();
  for (const crypto of cryptos || []) {
    if (crypto?._id) ids.add(crypto._id);
  }
  for (const tx of transactions || []) {
    if (tx?.cryptoId) ids.add(tx.cryptoId);
  }
  for (const holding of holdings || []) {
    if (holding?.cryptoId) ids.add(holding.cryptoId);
  }
  for (const cryptoId of ids) {
    if (!cryptoId || cryptoId === 'monero@monero') continue;
    const oldStandard = new Map();
    for (const addressType of getAddressTypes(cryptoId)) {
      const key = `_cs_addr_${cryptoId}_${addressType.value}`;
      let old = null;
      try {
        old = localStorage.getItem(key);
      } catch {}
      if (!old) continue;
      const fresh = generateAddress(cryptoId, addressType.value);
      try {
        localStorage.setItem(key, fresh);
      } catch {}
      if (old !== fresh) oldStandard.set(old, fresh);
    }
    if (oldStandard.size) standardMap.set(cryptoId, oldStandard);
    const fromKey = `_cs_addr_${cryptoId}:from_standard`;
    let oldFrom = null;
    try {
      oldFrom = localStorage.getItem(fromKey);
    } catch {}
    if (oldFrom) {
      const freshFrom = generateAddress(`${cryptoId}:from`, 'standard');
      try {
        localStorage.setItem(fromKey, freshFrom);
      } catch {}
      if (oldFrom !== freshFrom) fromMap.set(cryptoId, new Map([[oldFrom, freshFrom]]));
    }
  }
  let txChanged = false;
  for (const tx of transactions || []) {
    const standards = standardMap.get(tx.cryptoId);
    const froms = fromMap.get(tx.cryptoId);
    if (tx.from) {
      const nextFrom = froms?.get(tx.from) || standards?.get(tx.from);
      if (nextFrom && nextFrom !== tx.from) {
        tx.from = nextFrom;
        txChanged = true;
      }
    }
    if (tx.to) {
      const nextTo = standards?.get(tx.to) || froms?.get(tx.to);
      if (nextTo && nextTo !== tx.to) {
        tx.to = nextTo;
        txChanged = true;
      }
    }
    if (tx.type === 'swap' && !tx.incoming && tx.to
      && !standards?.has(tx.to) && !froms?.has(tx.to)
      && tx.cryptoId && tx.cryptoId !== 'monero@monero') {
      const freshTo = generateAddress(tx.cryptoId);
      if (freshTo !== tx.to) {
        tx.to = freshTo;
        txChanged = true;
      }
    }
  }
  try {
    localStorage.setItem(ADDR_VERSION_KEY, ADDR_VERSION);
  } catch {}
  return txChanged;
}

// Claves ficticias con aspecto real para la pantalla "Exportar clave privada".
export function getExportKeys(crypto) {
  const cryptoId = crypto._id;
  const address = getReceiveAddress(cryptoId);
  const hex64 = () => randomString(64, HEX);
  if (cryptoId === 'monero@monero') {
    return {
      address,
      privatespendkey: getStored(`_cs_key_spend_${cryptoId}`, hex64),
      privateviewkey: getStored(`_cs_key_view_${cryptoId}`, hex64),
      publicspendkey: getStored(`_cs_key_pub_spend_${cryptoId}`, hex64),
      publicviewkey: getStored(`_cs_key_pub_view_${cryptoId}`, hex64),
    };
  }
  return {
    address,
    privatekey: getStored(`_cs_key_priv_${cryptoId}`, hex64),
  };
}
