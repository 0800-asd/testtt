<script>
import { RouterView } from 'vue-router';
import { watch } from 'vue';
import { Capacitor } from '@capacitor/core';
import PinGate from './components/PinGate.vue';
import { state, clearPortfolio } from './lib/store.js';
import { setLanguage } from './lib/i18n.js';
import { hasPin, clearPin } from './lib/pin.js';
import { initXmrWallet, refreshXmrWallet } from './lib/xmr-wallet.js';

const LOCK_AFTER_HIDDEN_MS = 30 * 1000;

export default {
  components: {
    RouterView,
    PinGate,
  },
  data() {
    return {
      locked: true,
      pinExists: hasPin(),
      hiddenAt: null,
    };
  },
  created() {
    this.stopLanguageWatch = watch(() => state.language, async (language) => {
      await setLanguage(language);
    });
  },
  async mounted() {
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('cs-logout', this.onLogout);
    try {
      // Carcasa nativa WKWebView (IPA sin Mac): misma clase que la app iOS de Capacitor.
      if (window.webkit?.messageHandlers?.theme) {
        document.documentElement.classList.add('platform--ios');
        return;
      }
      if (Capacitor.isNativePlatform()) {
        document.documentElement.classList.add(`platform--${Capacitor.getPlatform()}`);
        const { StatusBar } = await import('@capacitor/status-bar');
        await StatusBar.setOverlaysWebView({ overlay: true });
      }
    } catch (err) {
      console.warn(err);
    }
  },
  beforeUnmount() {
    this.stopLanguageWatch?.();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('cs-logout', this.onLogout);
  },
  methods: {
    onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        this.hiddenAt = Date.now();
      } else if (document.visibilityState === 'visible') {
        const away = this.hiddenAt ? (Date.now() - this.hiddenAt) : 0;
        this.hiddenAt = null;
        if (away > LOCK_AFTER_HIDDEN_MS && hasPin() && !this.locked) {
          this.lock();
        }
      }
    },
    lock() {
      this.pinExists = hasPin();
      this.locked = true;
    },
    async onUnlocked(pin) {
      this.pinExists = true;
      try {
        await initXmrWallet(pin);
      } catch (err) {
        console.warn('No se pudo inicializar la wallet XMR:', err);
      }
      this.locked = false;
      refreshXmrWallet().catch(() => {});
    },
    onLogout() {
      clearPin();
      clearPortfolio();
      this.pinExists = false;
      this.locked = true;
      try {
        if (this.$route?.name !== 'home') {
          this.$router.replace({ name: 'home' }).catch(() => {});
        }
      } catch {}
    },
  },
};
</script>

<template>
  <PinGate
    v-if="locked"
    :setup="!pinExists"
    @unlocked="onUnlocked"
    @logout="onLogout"
  />
  <RouterView v-else />
</template>

<style lang="scss">
  #app {
    width: 100%;
    height: 100%;
  }
</style>
