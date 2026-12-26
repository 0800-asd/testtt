<script>
import localLogos from '../assets/data/logos.json';

import BlockchainIcon from '../assets/svg/blockchain.svg';
import TokenIcon from '../assets/svg/token.svg';

export default {
  components: {
    BlockchainIcon,
    TokenIcon,
  },
  props: {
    crypto: {
      type: Object,
      required: true,
    },
    platform: {
      type: Object,
      default: undefined,
    },
  },
  data() {
    return {
      baseUrl: this.$account.getBaseURL('price'),
      version: this.env.VITE_VERSION,
      cryptoLogoError: false,
      platformLogoError: false,
    };
  },
  computed: {
    theme() {
      return this.$resolvedTheme === 'dark' ? 'dark' : 'light';
    },
    cryptoLogoSrc() {
      return this.logoSrc(this.crypto.logo);
    },
  },
  methods: {
    // Logos oficiales de CoinSpace: primero locales (todas las monedas soportadas y
    // tokens principales); el resto a través de /api/logo en Vercel para evitar CORS/bloqueos.
    logoSrc(logo) {
      if (!logo) return '';
      if (localLogos.includes(logo)) {
        return `./logos/${this.theme}/${logo}`;
      }
      if (location.protocol === 'https:' || location.protocol === 'http:') {
        return `./api/logo?file=${encodeURIComponent(logo)}&theme=${this.theme}`;
      }
      return `${this.baseUrl}logo${this.theme === 'dark' ? '-dark' : ''}/${logo}?ver=${this.version}`;
    },
  },
};
</script>

<template>
  <div class="&">
    <img
      v-if="crypto.logo && !cryptoLogoError"
      loading="lazy"
      class="&__crypto"
      :src="cryptoLogoSrc"
      :alt="crypto.name"
      @error="cryptoLogoError = true"
    >
    <BlockchainIcon
      v-else-if="crypto.type === 'custom'"
      class="&__crypto"
    />
    <TokenIcon
      v-else
      class="&__crypto"
    />
    <template v-if="crypto.type === 'token'">
      <img
        v-if="platform?.logo && !platformLogoError"
        loading="lazy"
        class="&__platform"
        :src="logoSrc(platform.logo)"
        :alt="platform.name"
        @error="platformLogoError = true"
      >
      <TokenIcon
        v-else
        class="&__platform"
      />
    </template>
  </div>
</template>

<style lang="scss">
  .#{ $filename } {
    position: relative;
    width: 100%;
    height: 100%;

    &__crypto {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    &__platform {
      position: absolute;
      right: -12.5%;
      bottom: -12.5%;
      width: 50%;
      height: 50%;
      border-radius: 50%;
      box-shadow: 0 0 0 1px var(--color-background);
    }
  }
</style>
