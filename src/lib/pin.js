const PIN_KEY = '_cs_pin_hash';

async function hashPin(pin) {
  const data = new TextEncoder().encode(`coinwallet:${pin}`);
  try {
    if (globalThis.crypto?.subtle) {
      const buffer = await globalThis.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buffer))
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {}
  // Respaldo si crypto.subtle no está disponible (contexto no seguro).
  let hash = 5381;
  for (const byte of data) {
    hash = ((hash * 33) ^ byte) >>> 0;
  }
  return `fallback-${hash.toString(16)}`;
}

export function hasPin() {
  try {
    return !!localStorage.getItem(PIN_KEY);
  } catch {
    return false;
  }
}

export async function setPin(pin) {
  const hash = await hashPin(pin);
  try {
    localStorage.setItem(PIN_KEY, hash);
  } catch {}
  return hash;
}

export async function verifyPin(pin) {
  let stored = null;
  try {
    stored = localStorage.getItem(PIN_KEY);
  } catch {}
  if (!stored) return false;
  return (await hashPin(pin)) === stored;
}

export function clearPin() {
  try {
    localStorage.removeItem(PIN_KEY);
  } catch {}
}
