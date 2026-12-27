// Cargador del motor de Monero (MoneroCoreJS) para construir transacciones.
// Usa el WASM oficial de CoinSpace cuando hay WebAssembly y, si el dispositivo
// no lo tiene (iOS antiguos/WKWebView sin WASM), cae al respaldo asm.js oficial.
import createModule from './monero-core.js';

class MoneroCoreJS {
  constructor(Module) {
    this.Module = Module;
  }

  createTx(data) {
    return this._run('createTx', [JSON.stringify(data)]);
  }

  _run(method, args) {
    try {
      return this.Module[method].apply(this.Module, args);
    } catch (exception) {
      let message = 'MoneroCoreJS wasm error';
      try {
        message = this.Module.getExceptionMessage(exception);
      } catch {}
      throw new Error(message);
    }
  }
}

export default async function init(wasmPath) {
  if (typeof WebAssembly === 'object') {
    const options = {};
    if (wasmPath) {
      options.locateFile = () => wasmPath;
    }
    const Module = await createModule(options);
    return new MoneroCoreJS(Module);
  }
  // Respaldo asm.js (carga dinámica): autocontenido, no necesita el .wasm.
  const { default: createAsmModule } = await import('./monero-core-asm.js');
  const Module = await createAsmModule({});
  return new MoneroCoreJS(Module);
}
