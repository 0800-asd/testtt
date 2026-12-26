<script>
import { RouterView } from 'vue-router';
import { watch } from 'vue';
import { Capacitor } from '@capacitor/core';
import { state } from './lib/store.js';
import { setLanguage } from './lib/i18n.js';

export default {
  components: {
    RouterView,
  },
  created() {
    this.stopLanguageWatch = watch(() => state.language, async (language) => {
      await setLanguage(language);
    });
  },
  async mounted() {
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
  },
};
</script>

<template>
  <RouterView />
</template>

<style lang="scss">
  #app {
    width: 100%;
    height: 100%;
  }
</style>
