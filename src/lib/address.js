const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const HEX = '0123456789abcdef';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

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
  return String(cryptoId).split('@')[1] || '';
}

export function generateAddress(cryptoId, type = 'standard') {
  if (cryptoId === 'monero@monero') {
    const prefix = type === 'subaddress' ? '8' : '4';
    return prefix + randomString(94, BASE58);
  }
  if (cryptoId === 'bitcoin@bitcoin') {
    return 'bc1q' + randomString(38, BECH32);
  }
  if (cryptoId === 'bitcoin-cash@bitcoin-cash') {
    return 'bitcoincash:q' + randomString(38, BECH32);
  }
  if (cryptoId === 'litecoin@litecoin') {
    return 'ltc1q' + randomString(38, BECH32);
  }
  if (cryptoId === 'solana@solana') {
    return randomString(44, BASE58);
  }
  if (cryptoId === 'ripple@ripple') {
    return 'r' + randomString(33, BASE58);
  }
  if (cryptoId === 'tron@tron') {
    return 'T' + randomString(33, BASE58);
  }
  if (cryptoId === 'cardano@cardano') {
    return 'addr1q' + randomString(50, BECH32);
  }
  if (cryptoId === 'stellar@stellar') {
    return 'G' + randomString(55, BASE32);
  }
  if (cryptoId === 'zcash@zcash') {
    return 't1' + randomString(33, BASE58);
  }
  if (cryptoId === 'dash@dash') {
    return 'X' + randomString(33, BASE58);
  }
  if (cryptoId === 'dogecoin@dogecoin') {
    return 'D' + randomString(33, BASE58);
  }
  if (cryptoId === 'sui@sui') {
    return '0x' + randomString(64, HEX);
  }
  if (cryptoId === 'toncoin@toncoin') {
    return 'UQ' + randomString(46, BASE64URL);
  }
  if (cryptoId === 'kaspa@kaspa') {
    return 'kaspa:' + randomString(61, BECH32);
  }
  if (cryptoId === 'avalanche@avalanche-c-chain') {
    return 'X-avax1' + randomString(38, BECH32);
  }
  if (cryptoId === 'binance-coin@binance-smart-chain') {
    return '0x' + randomString(40, HEX);
  }
  const platform = getPlatform(cryptoId);
  if (['ethereum', 'ethereum-classic', 'polygon', 'fantom', 'sonic', 'arbitrum', 'base', 'optimism', 'binance-smart-chain'].includes(platform)) {
    return '0x' + randomString(40, HEX);
  }
  if (platform === 'solana') {
    return randomString(44, BASE58);
  }
  if (platform === 'tron') {
    return 'T' + randomString(33, BASE58);
  }
  if (platform === 'stellar') {
    return 'G' + randomString(55, BASE32);
  }
  if (platform === 'sui') {
    return '0x' + randomString(64, HEX);
  }
  if (platform === 'toncoin') {
    return 'UQ' + randomString(46, BASE64URL);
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

export function newTxId() {
  return randomString(64, HEX);
}

export function newShortId() {
  return `${Date.now().toString(36)}-${randomString(12, HEX)}`;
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
