import './assets/styles/app.scss';
import './assets/styles/common.scss';

import { computed, createApp } from 'vue';
import App from './App.vue';
import router from './router.js';
import i18n, { setLanguage } from './lib/i18n.js';
import {
  state,
  account,
  currentWallet,
  cryptos,
  initTheme,
  initPriceRefresh,
  initPendingConfirmations,
  syncLegacyMoneroTimestamps,
  refreshCatalog,
} from './lib/store.js';
import { defineAppProperty, safeOpen } from './lib/helpers.js';
import { utils } from './lib/utils.js';
import { UI_VERSION, APP_VERSION } from './lib/version.js';
import { initXmrRefresh } from './lib/xmr-wallet.js';

async function main() {
  document.addEventListener('touchstart', () => {}, false); // fix safari :active bug

  initTheme();
  await setLanguage(state.language);

  const app = createApp(App);

  defineAppProperty(app, 'env', {
    VITE_PLATFORM: 'web',
    VITE_BUILD_TYPE: 'web',
    VITE_DISTRIBUTION: 'web',
    VITE_VERSION: UI_VERSION,
    VITE_NAME: 'coinwallet',
  });
  defineAppProperty(app, 'APP_VERSION', APP_VERSION);
  defineAppProperty(app, '$state', state);
  defineAppProperty(app, '$account', account);
  defineAppProperty(app, '$showRampsAndExchangeAndStaking', true);
  defineAppProperty(app, '$safeOpen', safeOpen);
  defineAppProperty(app, '$fiat', function(value = 0, style = 'currency', options = {}) {
    return this.$n(Number(value), style, {
      currency: state.currency,
      ...options,
    });
  });
  defineAppProperty(app, '$fiatPrecise', function(value = 0, style = 'currency', options = {}) {
    const maximumFractionDigits = utils.getPrecision(value);
    return this.$n(Number(value), style, {
      maximumFractionDigits,
      currency: state.currency,
      ...options,
    });
  });
  defineAppProperty(app, '$currency', computed(() => state.currency));
  defineAppProperty(app, '$user', state.user);
  defineAppProperty(app, '$cryptos', computed(() => cryptos.value));
  defineAppProperty(app, '$isHiddenBalance', computed(() => state.isHiddenBalance));
  defineAppProperty(app, '$isOnion', computed(() => state.isOnion));
  defineAppProperty(app, '$resolvedTheme', computed(() => state.resolvedTheme));
  defineAppProperty(app, '$wallet', computed(() => currentWallet.value));
  defineAppProperty(app, '$walletState', computed(() => {
    return currentWallet.value ? 'loaded' : undefined;
  }));
  defineAppProperty(app, '$STATE_LOADING', 'loading');
  defineAppProperty(app, '$STATE_LOADED', 'loaded');
  defineAppProperty(app, '$STATE_ERROR', 'error');

  app.use(i18n);
  app.use(router);

  await router.isReady();
  app.mount('#app');

  // PWA: service worker solo en web (http/https), no en la carcasa nativa app:// de Capacitor.
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('No se pudo registrar el service worker:', err);
    });
  }

  initPriceRefresh();
  initPendingConfirmations();
  refreshCatalog();
  syncLegacyMoneroTimestamps();
  initXmrRefresh();
}

main().catch((err) => {
  console.error(err);
  document.getElementById('app').innerHTML = '<pre style="padding:24px;white-space:pre-wrap">' + String(err?.stack || err) + '</pre>';
});
