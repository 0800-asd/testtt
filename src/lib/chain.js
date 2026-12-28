// Configuración realista por cadena: comisiones simuladas, confirmaciones y blocktime.
// Se usa para que las monedas ficticias se comporten como redes reales.

const DEFAULT_CONFIG = {
  minConfirmations: 3,
  intervalMs: 30000,
  blocktime: 30,
  fee: { default: '0.00001234', fast: '0.00002468' },
};

const CHAINS = {
  bitcoin: {
    minConfirmations: 2,
    intervalMs: 600000,
    blocktime: 600,
    fee: { default: '0.00001234', fast: '0.00002468' },
  },
  'bitcoin-cash': {
    minConfirmations: 2,
    intervalMs: 600000,
    blocktime: 600,
    fee: { default: '0.00001', fast: '0.00002' },
  },
  litecoin: {
    minConfirmations: 3,
    intervalMs: 150000,
    blocktime: 150,
    fee: { default: '0.00008', fast: '0.00015' },
  },
  dogecoin: {
    minConfirmations: 3,
    intervalMs: 60000,
    blocktime: 60,
    fee: { default: '0.05', fast: '0.1' },
  },
  dash: {
    minConfirmations: 3,
    intervalMs: 150000,
    blocktime: 150,
    fee: { default: '0.00002', fast: '0.00004' },
  },
  zcash: {
    minConfirmations: 3,
    intervalMs: 75000,
    blocktime: 75,
    fee: { default: '0.00005', fast: '0.00008' },
  },
  monero: {
    minConfirmations: 10,
    intervalMs: 120000,
    blocktime: 120,
    fee: { default: '0.00003268', fast: '0.000817' },
  },
  ethereum: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 12,
    fee: { default: '0.00042', fast: '0.0008' },
  },
  arbitrum: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 2,
    fee: { default: '0.00008', fast: '0.00016' },
  },
  base: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 2,
    fee: { default: '0.00008', fast: '0.00016' },
  },
  optimism: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 2,
    fee: { default: '0.00008', fast: '0.00016' },
  },
  'binance-smart-chain': {
    minConfirmations: 3,
    intervalMs: 3000,
    blocktime: 3,
    fee: { default: '0.00021', fast: '0.0004' },
  },
  solana: {
    minConfirmations: 1,
    intervalMs: 2000,
    blocktime: 1,
    fee: { default: '0.000005', fast: '0.00001' },
  },
  ripple: {
    minConfirmations: 1,
    intervalMs: 4000,
    blocktime: 4,
    fee: { default: '0.000012', fast: '0.00002' },
  },
  tron: {
    minConfirmations: 1,
    intervalMs: 3000,
    blocktime: 3,
    fee: { default: '1.5', fast: '3' },
  },
  cardano: {
    minConfirmations: 2,
    intervalMs: 20000,
    blocktime: 20,
    fee: { default: '0.17', fast: '0.25' },
  },
  stellar: {
    minConfirmations: 1,
    intervalMs: 5000,
    blocktime: 5,
    fee: { default: '0.00001', fast: '0.00002' },
  },
  sui: {
    minConfirmations: 1,
    intervalMs: 2000,
    blocktime: 1,
    fee: { default: '0.002', fast: '0.004' },
  },
  toncoin: {
    minConfirmations: 1,
    intervalMs: 5000,
    blocktime: 5,
    fee: { default: '0.005', fast: '0.01' },
  },
  kaspa: {
    minConfirmations: 10,
    intervalMs: 2000,
    blocktime: 1,
    fee: { default: '0.01', fast: '0.02' },
  },
  'avalanche-c-chain': {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 2,
    fee: { default: '0.0002', fast: '0.0004' },
  },
  'ethereum-classic': {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 13,
    fee: { default: '0.00042', fast: '0.0008' },
  },
  polygon: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 2,
    fee: { default: '0.001', fast: '0.002' },
  },
  sonic: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 1,
    fee: { default: '0.0002', fast: '0.0004' },
  },
  fantom: {
    minConfirmations: 2,
    intervalMs: 12000,
    blocktime: 1,
    fee: { default: '0.0002', fast: '0.0004' },
  },
};

export function getPlatformId(crypto, platform) {
  if (crypto?.platform) {
    return String(crypto.platform).split(':')[0];
  }
  if (platform?.platform) return String(platform.platform).split(':')[0];
  return String(platform?._id || crypto?._id || '').split('@')[1]?.split(':')[0] || '';
}

export function getChainConfig(crypto, platform) {
  const id = getPlatformId(crypto, platform);
  return { ...DEFAULT_CONFIG, ...(CHAINS[id] || {}) };
}

export function getConfirmationConfig(crypto, platform) {
  const config = getChainConfig(crypto, platform);
  return {
    minConfirmations: config.minConfirmations,
    intervalMs: config.intervalMs,
  };
}

export function getBlocktime(crypto, platform) {
  return getChainConfig(crypto, platform).blocktime;
}

export function getFakeFee({ crypto, platform, feeRate = 'default' } = {}) {
  const config = getChainConfig(crypto, platform);
  const symbol = platform?.symbol || crypto?.symbol || '';
  const decimals = platform?.decimals ?? crypto?.decimals ?? 12;
  const rates = config.fee || DEFAULT_CONFIG.fee;
  const key = feeRate === 'fast' || feeRate === 'fastest' ? 'fast' : 'default';
  const fee = rates[key] || rates.default || DEFAULT_CONFIG.fee.default;
  return { fee, symbol, decimals };
}

export function randomConfirmationDelay(intervalMs) {
  const base = Number(intervalMs) || DEFAULT_CONFIG.intervalMs;
  return Math.round(base * (0.9 + Math.random() * 0.2));
}
