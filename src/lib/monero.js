// Búsqueda de transacciones reales de Monero en xmrchain.net (API pública con CORS).
const API_BASE = 'https://xmrchain.net/api';
const HASH_RE = /^[0-9a-f]{64}$/i;

let cachedPool = [];
let cachedPoolAt = 0;

async function fetchJSON(url, timeout = 15000) {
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

async function fetchJSONRetry(url, attempts = 2) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fetchJSON(url);
    } catch (err) {
      lastError = err;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

function normalizeHash(hash) {
  return String(hash || '').toLowerCase();
}

export function isValidMoneroTxHash(hash) {
  return HASH_RE.test(String(hash || '').trim());
}

async function loadMoneroPool() {
  const data = await fetchJSONRetry(`${API_BASE}/transactions?limit=2`);
  const blocks = data?.data?.blocks || [];
  const candidates = [];
  for (const block of blocks) {
    if (!Number.isFinite(block.timestamp)) continue;
    for (const tx of block.txs || []) {
      if (tx.coinbase) continue;
      const hash = normalizeHash(tx.tx_hash);
      if (!HASH_RE.test(hash)) continue;
      candidates.push({
        hash,
        feeAtomic: Number(tx.tx_fee) || 0,
        timestamp: block.timestamp * 1000,
        blockHeight: block.height,
        confirmations: 10,
      });
    }
  }
  if (!candidates.length) throw new Error('No recent Monero transactions');
  return candidates;
}

// Devuelve una transacción real reciente (no coinbase) de la red Monero.
// exclude: hashes que ya están en uso en el historial para no repetirlos.
export async function fetchRecentMoneroTx(exclude = []) {
  const used = new Set((exclude || []).map((hash) => normalizeHash(hash)));
  let pool = cachedPool;
  if (!pool.length || (Date.now() - cachedPoolAt) > 45000) {
    try {
      pool = await loadMoneroPool();
      cachedPool = pool;
      cachedPoolAt = Date.now();
    } catch (err) {
      if (!pool.length) throw err;
    }
  }
  let available = pool.filter((item) => !used.has(item.hash));
  if (!available.length) {
    // Todos los hashes en caché están usados: se piden datos frescos una vez.
    try {
      pool = await loadMoneroPool();
      cachedPool = pool;
      cachedPoolAt = Date.now();
      available = pool.filter((item) => !used.has(item.hash));
    } catch {}
  }
  if (!available.length) throw new Error('No recent Monero transactions');
  const recent = available.slice(0, 14);
  return recent[Math.floor(Math.random() * recent.length)];
}

async function fetchBlock(height) {
  const data = await fetchJSONRetry(`${API_BASE}/block/${height}`);
  const block = data?.data;
  if (data?.status !== 'success' || !block || Number(block.block_height) !== height) {
    throw new Error('Block not found');
  }
  return {
    height,
    timestamp: Number(block.timestamp),
    txs: block.txs || [],
  };
}

// Busca una transacción real de Monero en un bloque cuya fecha sea lo más cercana posible
// a targetMs. Devuelve también la fecha real del bloque para que TXID y fecha concuerden.
export async function findMoneroTxNearTime(targetMs, exclude = []) {
  const used = new Set((exclude || []).map(normalizeHash));
  const targetSec = Math.floor(targetMs / 1000);
  const recent = await fetchJSONRetry(`${API_BASE}/transactions?limit=1`);
  const tipBlock = recent?.data?.blocks?.[0];
  const tipHeight = Number(tipBlock?.height);
  const tipTime = Number(tipBlock?.timestamp);
  if (!Number.isFinite(tipHeight) || !Number.isFinite(tipTime)) {
    return fetchRecentMoneroTx(exclude);
  }
  let blockTime = 120;
  try {
    const info = await fetchJSONRetry(`${API_BASE}/networkinfo`);
    blockTime = Number(info?.data?.target) || 120;
  } catch {}

  const blocks = new Map();
  const addBlock = (block) => {
    if (block) blocks.set(block.height, block);
  };
  addBlock({ height: tipHeight, timestamp: tipTime, txs: tipBlock.txs || [] });

  let height = Math.max(1, Math.min(tipHeight, Math.round(tipHeight + (targetSec - tipTime) / blockTime)));
  let current = null;
  for (let iteration = 0; iteration < 4; iteration += 1) {
    if (height === tipHeight) {
      current = blocks.get(tipHeight);
    } else {
      try {
        current = await fetchBlock(height);
        addBlock(current);
      } catch {
        current = null;
      }
    }
    if (!current) break;
    const diff = targetSec - current.timestamp;
    if (Math.abs(diff) <= Math.max(90, blockTime)) break;
    const nextHeight = Math.max(1, Math.min(tipHeight, Math.round(current.height + diff / blockTime)));
    if (nextHeight === current.height) break;
    height = nextHeight;
  }

  const baseHeight = current ? current.height : height;
  const neighbors = [baseHeight - 1, baseHeight + 1].filter((h) => h >= 1 && h <= tipHeight && !blocks.has(h));
  if (neighbors.length) {
    const results = await Promise.allSettled(neighbors.map(fetchBlock));
    for (const result of results) {
      if (result.status === 'fulfilled') addBlock(result.value);
    }
  }

  let best = null;
  for (const block of blocks.values()) {
    const diff = Math.abs(block.timestamp - targetSec);
    const candidates = (block.txs || []).filter((tx) => {
      if (tx.coinbase) return false;
      const hash = normalizeHash(tx.tx_hash);
      return HASH_RE.test(hash) && !used.has(hash);
    });
    if (!candidates.length) continue;
    if (!best || diff < best.diff) {
      best = { block, diff, candidates };
    }
  }
  if (best) {
    const tx = best.candidates[Math.floor(Math.random() * Math.min(best.candidates.length, 8))];
    return {
      hash: normalizeHash(tx.tx_hash),
      feeAtomic: Number(tx.tx_fee) || 0,
      timestamp: best.block.timestamp * 1000,
      blockHeight: best.block.height,
      confirmations: 10,
    };
  }
  return fetchRecentMoneroTx(exclude);
}

// Altura actual de la red Monero y tiempo objetivo de bloque.
export async function fetchMoneroNetworkInfo() {
  const data = await fetchJSONRetry(`${API_BASE}/networkinfo`);
  const info = data?.data;
  if (data?.status !== 'success' || !info) {
    throw new Error('Network info unavailable');
  }
  return {
    height: Number(info.height) || 0,
    target: Number(info.target) || 120,
    difficulty: Number(info.difficulty) || 0,
    txPoolSize: Number(info.tx_pool_size) || 0,
  };
}

// Busca una transacción concreta por su TXID. Lanza error con code NOT_FOUND si no existe.
export async function lookupMoneroTx(hash) {
  const normalized = normalizeHash(String(hash || '').trim());
  if (!HASH_RE.test(normalized)) {
    const err = new Error('Invalid transaction ID');
    err.code = 'INVALID';
    throw err;
  }
  const data = await fetchJSONRetry(`${API_BASE}/transaction/${encodeURIComponent(normalized)}`);
  const tx = data?.data;
  const found = data?.status === 'success'
    && tx
    && normalizeHash(tx.tx_hash) === normalized
    && Number(tx.block_height) > 0;
  if (!found) {
    const err = new Error('Transaction not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  return {
    hash: normalized,
    feeAtomic: Number(tx.tx_fee) || 0,
    timestamp: Number(tx.timestamp) ? Number(tx.timestamp) * 1000 : Date.now(),
    confirmations: Number(tx.confirmations) || 0,
    blockHeight: Number(tx.block_height) || 0,
  };
}
