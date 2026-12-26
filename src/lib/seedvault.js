// Cifrado local de la semilla Monero (solo en el dispositivo).
// Usa SHA-256 puro (sin WebCrypto) para funcionar también en contextos no seguros
// (por ejemplo, la carcasa WKWebView con esquema app://).
import { sha256 } from '@noble/hashes/sha256';
import { hex } from '@scure/base';
import { getDeviceSeedBytes } from './api.js';

const PIN_KEY = '_cs_xmr_seed_pin_v1';
const DEVICE_KEY = '_cs_xmr_seed_dev_v1';
const LEGACY_KEY = '_cs_xmr_seed_v1';
const ITERATIONS = 4096;
const SEED_HEX_RE = /^[0-9a-f]{128}$/i;

function concat(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function utf8(text) {
  return new TextEncoder().encode(String(text));
}

function randomBytes(length) {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function deriveKey(secret, salt) {
  let key = sha256(concat(utf8(secret), salt));
  for (let i = 1; i < ITERATIONS; i += 1) {
    key = sha256(concat(key, salt));
  }
  return key;
}

function xorStream(key, length) {
  const out = new Uint8Array(length);
  let offset = 0;
  let counter = 0;
  while (offset < length) {
    const block = sha256(concat(key, Uint8Array.of(
      counter & 0xff,
      (counter >> 8) & 0xff,
      (counter >> 16) & 0xff,
      (counter >> 24) & 0xff,
    )));
    const take = Math.min(block.length, length - offset);
    for (let i = 0; i < take; i += 1) {
      out[offset + i] = block[i];
    }
    offset += take;
    counter += 1;
  }
  return out;
}

function encrypt(seedHex, secret) {
  const salt = randomBytes(16);
  const key = deriveKey(secret, salt);
  const plain = hex.decode(seedHex);
  const cipher = xorStream(key, plain.length);
  for (let i = 0; i < plain.length; i += 1) {
    cipher[i] ^= plain[i];
  }
  const tag = sha256(concat(key, cipher));
  return {
    v: 1,
    salt: hex.encode(salt),
    cipher: hex.encode(cipher),
    tag: hex.encode(tag),
  };
}

function decrypt(record, secret) {
  try {
    if (!record || record.v !== 1 || !record.salt || !record.cipher || !record.tag) {
      return null;
    }
    const salt = hex.decode(record.salt);
    const cipher = hex.decode(record.cipher);
    const key = deriveKey(secret, salt);
    const tag = hex.encode(sha256(concat(key, cipher)));
    if (tag !== record.tag) return null;
    const plain = xorStream(key, cipher.length);
    for (let i = 0; i < cipher.length; i += 1) {
      plain[i] ^= cipher[i];
    }
    const result = hex.encode(plain);
    return SEED_HEX_RE.test(result) ? result : null;
  } catch {
    return null;
  }
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function deviceSecret() {
  return `device:${hex.encode(getDeviceSeedBytes())}`;
}

function pinSecret(pin) {
  return `pin:${pin}`;
}

function readLegacySeed() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (raw && SEED_HEX_RE.test(raw)) return raw.toLowerCase();
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed === 'string' && SEED_HEX_RE.test(parsed)) return parsed.toLowerCase();
      } catch {}
    }
  } catch {}
  return null;
}

function storeEncrypted(seedHex, pin) {
  const plain = seedHex.toLowerCase();
  writeJson(DEVICE_KEY, encrypt(plain, deviceSecret()));
  if (pin) {
    writeJson(PIN_KEY, encrypt(plain, pinSecret(pin)));
  } else {
    try {
      localStorage.removeItem(PIN_KEY);
    } catch {}
  }
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {}
}

// Devuelve la semilla existente descifrándola con el PIN (o con la clave del dispositivo).
export function unlockSeed(pin) {
  const legacy = readLegacySeed();
  if (legacy) {
    if (pin) {
      // Migra la semilla antigua en claro a formato cifrado con PIN.
      storeEncrypted(legacy, pin);
    }
    return legacy;
  }
  if (pin) {
    const fromPin = decrypt(readJson(PIN_KEY), pinSecret(pin));
    if (fromPin) {
      // Mantiene actualizada la copia de respaldo del dispositivo.
      writeJson(DEVICE_KEY, encrypt(fromPin, deviceSecret()));
      return fromPin;
    }
  }
  const fromDevice = decrypt(readJson(DEVICE_KEY), deviceSecret());
  if (fromDevice) {
    if (pin) storeEncrypted(fromDevice, pin);
    return fromDevice;
  }
  return null;
}

// Genera una semilla nueva si no existe y la guarda cifrada.
export function getOrCreateSeed(pin) {
  const existing = unlockSeed(pin);
  if (existing) return existing;
  const created = hex.encode(randomBytes(64));
  storeEncrypted(created, pin);
  return created;
}

// Vuelve a cifrar la semilla con un PIN nuevo (p. ej. tras cerrar sesión).
export function rewrapSeed(seedHex, pin) {
  if (!SEED_HEX_RE.test(String(seedHex || ''))) return;
  storeEncrypted(seedHex, pin);
}

export function clearStoredSeed() {
  try {
    localStorage.removeItem(PIN_KEY);
    localStorage.removeItem(DEVICE_KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch {}
}
