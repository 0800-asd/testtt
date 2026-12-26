export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomBetween(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1));
}

export function randomDelay(min, max) {
  return sleep(randomBetween(min, max));
}

// Espera como mínimo minMs aunque la promesa termine antes (para que los loaders sean visibles).
export async function withMinDelay(promise, minMs) {
  const started = Date.now();
  try {
    return await promise;
  } finally {
    const elapsed = Date.now() - started;
    if (elapsed < minMs) {
      await sleep(minMs - elapsed);
    }
  }
}
