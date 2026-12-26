// Cargador del WASM oficial de Monero (MoneroCoreJS) para construir transacciones.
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
  const options = {};
  if (wasmPath) {
    options.locateFile = () => wasmPath;
  }
  const Module = await createModule(options);
  return new MoneroCoreJS(Module);
}
