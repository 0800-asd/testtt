<script>
import { copyText } from '../../lib/helpers.js';
import { randomDelay } from '../../lib/delay.js';
import { state, getCrypto, getPlatform } from '../../lib/store.js';
import { getExportKeys } from '../../lib/address.js';
import { initXmrWallet, getXmrKeys } from '../../lib/xmr-wallet.js';

import CsButton from '../../components/CsButton.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import CopyIcon from '../../assets/svg/copy.svg';
import DangerTriangleIcon from '../../assets/svg/dangerTriangle.svg';

export default {
  components: {
    MainLayout,
    CsButton,
    CopyIcon,
    DangerTriangleIcon,
  },
  data() {
    return {
      shown: false,
      isCopied: false,
      isLoading: false,
      keys: undefined,
    };
  },
  computed: {
    cryptoId() {
      return this.$route.params.cryptoId;
    },
    crypto() {
      return getCrypto(this.cryptoId);
    },
    platform() {
      return getPlatform(this.crypto);
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    fields() {
      if (!this.keys) return [];
      return [
        ['address', this.$t('Public address')],
        ['privatekey', this.$t('Private key')],
        ['publicviewkey', this.$t('Public view key')],
        ['privateviewkey', this.$t('Private view key')],
        ['publicspendkey', this.$t('Public spend key')],
        ['privatespendkey', this.$t('Private spend key')],
      ].filter(([key]) => !!this.keys[key]);
    },
  },
  methods: {
    async show() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        if (this.isRealXmr) {
          await initXmrWallet().catch(() => {});
          await randomDelay(600, 1000);
          this.keys = getXmrKeys();
        } else {
          await randomDelay(1000, 1600);
          this.keys = getExportKeys(this.crypto);
        }
        this.shown = true;
      } finally {
        this.isLoading = false;
      }
    },
    async copy() {
      const ok = await copyText(JSON.stringify(this.keys, null, 2));
      if (!ok) return;
      this.isCopied = true;
      setTimeout(() => {
        this.isCopied = false;
      }, 1000);
    },
    back() {
      if (this.shown) {
        this.shown = false;
        return;
      }
      if (window.history.state?.back) {
        this.$router.back();
      } else {
        this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
      }
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Export private keys')"
    :onBack="back"
  >
    <div
      v-if="!shown"
      class="cs-export__container"
    >
      <div class="cs-export__warning cs-export__group">
        <div class="cs-export__warning-title">
          <DangerTriangleIcon class="cs-export__danger_triangle" /> {{ $t('Warning!') }}
        </div>
        <div class="cs-export__warning-info">
          {{ $t("Your private keys are keys to your funds so DO NOT SHARE them with anyone unless you'd like them to have access to your funds.") }}
        </div>
      </div>
      <CsButton
        type="primary"
        :isLoading="isLoading"
        @click="show"
      >
        {{ $t('Show') }}
      </CsButton>
    </div>

    <div
      v-else
      class="cs-export__container"
    >
      <div class="cs-export__keys cs-export__group">
        <div class="cs-export__data">
          <div
            v-for="[key, label] in fields"
            :key="key"
            class="cs-export__item"
          >
            <div class="cs-export__item-title">
              {{ label }}
            </div>
            <div
              class="cs-export__item-subtitle"
              dir="ltr"
            >
              {{ keys[key] }}
            </div>
          </div>
        </div>
      </div>
      <CsButton
        type="primary-link"
        @click="copy"
      >
        <CopyIcon class="cs-export__copy-icon" />
        {{ isCopied ? $t('Copied!') : $t('Copy') }}
      </CsButton>
    </div>
  </MainLayout>
</template>

<style lang="scss">
  .cs-export {
    &__container {
      display: flex;
      flex-direction: column;
      flex-grow: 1;
      gap: var(--spacing-3xl);
    }

    &__group {
      &:last-of-type {
        flex-grow: 1;
      }
    }

    &__warning {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-md);
    }

    &__warning-title {
      @include text-md;
      @include text-bold;
      display: flex;
      align-items: flex-start;
      color: var(--color-danger);
      gap: var(--spacing-xs);
    }

    &__danger_triangle {
      width: var(--spacing-xl);
      flex-shrink: 0;
    }

    &__warning-info {
      @include text-md;
      color: var(--color-danger);
    }

    &__keys {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-3xl);
    }

    &__data {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    &__item {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-2xs);
    }

    &__item-title {
      @include text-md;
      color: var(--color-secondary);
    }

    &__item-subtitle {
      @include text-md;
      overflow-wrap: anywhere;
    }

    &__copy-icon {
      width: var(--spacing-xl);
      height: var(--spacing-xl);
    }
  }
</style>
