<script>
import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import CsFormTextareaReadonly from '../../components/CsForm/CsFormTextareaReadonly.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { randomDelay } from '../../lib/delay.js';

import PasteIcon from '../../assets/svg/paste.svg';

export default {
  components: {
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsFormGroup,
    CsFormInput,
    CsFormTextareaReadonly,
    PasteIcon,
  },
  data() {
    return {
      connected: false,
      uri: '',
      error: undefined,
      isLoading: false,
      isPasteAvailable: typeof navigator.clipboard?.readText === 'function',
      session: {
        peer: {
          metadata: {
            name: 'WalletConnect',
            url: 'https://walletconnect.com',
          },
        },
      },
    };
  },
  methods: {
    async connect() {
      if (this.isLoading) return;
      this.error = undefined;
      const uri = String(this.uri || '').trim();
      if (!/^wc:.+/.test(uri) || uri.length < 12) {
        this.error = this.$t('Invalid URI');
        return;
      }
      this.isLoading = true;
      try {
        await randomDelay(1600, 2300);
        this.connected = true;
      } finally {
        this.isLoading = false;
      }
    },
    paste() {
      navigator.clipboard.readText().then((text) => {
        this.error = undefined;
        this.uri = text.trim();
      }, () => {});
    },
    async disconnect() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        await randomDelay(600, 1000);
        this.connected = false;
        this.uri = '';
      } finally {
        this.isLoading = false;
      }
    },
    back() {
      if (this.connected) {
        this.disconnect();
      } else if (window.history.state?.back) {
        this.$router.back();
      } else {
        this.$router.replace({ name: 'settings' });
      }
    },
  },
};
</script>

<template>
  <MainLayout
    v-if="connected"
    :title="$t('WalletConnect')"
    :onBack="disconnect"
  >
    <CsFormGroup class="cs-walletconnect__container">
      <div>{{ $t('Your wallet is connected to {name}.', { name: session?.peer.metadata.name }) }}</div>
      <CsFormTextareaReadonly
        :value="session?.peer.metadata.url"
        :label="$t('URL')"
      />
    </CsFormGroup>
    <CsButton
      type="danger-light"
      :isLoading="isLoading"
      @click="disconnect"
    >
      {{ $t('Disconnect') }}
    </CsButton>
  </MainLayout>
  <MainLayout
    v-else
    :title="$t('WalletConnect')"
    :onBack="back"
  >
    <CsFormGroup class="cs-walletconnect__container">
      <CsFormInput
        v-model="uri"
        :label="$t('WalletConnect URI')"
        :error="error"
        :clear="true"
        @update:modelValue="error = undefined"
      />

      <CsButtonGroup
        v-if="isPasteAvailable"
        class="cs-walletconnect__actions"
        type="circle"
      >
        <CsButton
          type="circle"
          @click="paste"
        >
          <template #circle>
            <PasteIcon />
          </template>
          {{ $t('Paste') }}
        </CsButton>
      </CsButtonGroup>
    </CsFormGroup>
    <CsButtonGroup class="cs-walletconnect__buttons">
      <CsButton
        type="primary"
        :isLoading="isLoading"
        @click="connect"
      >
        {{ $t('Connect') }}
      </CsButton>
      <CsButton
        type="primary-link"
        @click="$safeOpen('https://support.coin.space/hc/en-us/articles/27563411040404')"
      >
        {{ $t('What is WalletConnect?') }}
      </CsButton>
    </CsButtonGroup>
  </MainLayout>
</template>

<style lang="scss">
  .cs-walletconnect {
    &__container {
      flex-grow: 1;
    }

    &__actions {
      width: 100%;
      max-width: 25rem;
      align-self: center;
    }

    &__buttons {
      flex-shrink: 0;
    }
  }
</style>
