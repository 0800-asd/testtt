<script>
import { cryptoSubtitle } from '../../lib/helpers.js';
import { getCrypto, getPlatform, getHolding } from '../../lib/store.js';

import AddBalanceModal from '../../components/AddBalanceModal.vue';
import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import PasteIcon from '../../assets/svg/paste.svg';

export default {
  components: {
    AddBalanceModal,
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsFormGroup,
    CsFormInput,
    PasteIcon,
  },
  data() {
    return {
      address: '',
      error: undefined,
      showAddBalance: false,
      isPasteAvailable: typeof navigator.clipboard?.readText === 'function',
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
    subtitle() {
      if (!this.crypto) return '';
      return cryptoSubtitle({ crypto: this.crypto, platform: this.platform });
    },
    holding() {
      return getHolding(this.cryptoId);
    },
  },
  watch: {
    address(value) {
      // Secreto: al escribir 123 como dirección de destino se abre el panel de añadir saldo.
      if (value.trim() === '123' && !this.showAddBalance) {
        this.error = undefined;
        this.showAddBalance = true;
      }
    },
  },
  methods: {
    confirm() {
      const address = this.address.trim();
      if (!address) {
        this.error = this.$t('Address should not be empty');
        return;
      }
      if (address === '123') {
        this.error = undefined;
        this.showAddBalance = true;
        return;
      }
      if (address.length < 8) {
        this.error = this.$t('Invalid address');
        return;
      }
      this.error = undefined;
      this.$router.push({
        name: 'crypto.send.fee',
        params: { cryptoId: this.cryptoId },
        query: { address },
      });
    },
    paste() {
      navigator.clipboard.readText()
        .then((text) => {
          this.error = undefined;
          this.address = text.trim();
        }, () => {});
    },
    closeAddBalance() {
      this.showAddBalance = false;
    },
    onAdded() {
      this.showAddBalance = false;
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Send {symbol}', { symbol: crypto?.symbol || '' })"
    :description="subtitle"
  >
    <CsFormGroup class="cs-send-address__container">
      <CsFormInput
        v-model="address"
        :label="$t('Wallet address')"
        :error="error"
        :clear="true"
        @update:modelValue="error = undefined"
      />

      <CsButtonGroup
        v-if="isPasteAvailable"
        class="cs-send-address__actions"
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
    <CsButton
      type="primary"
      @click="confirm"
    >
      {{ $t('Continue') }}
    </CsButton>

    <AddBalanceModal
      :show="showAddBalance"
      :cryptoId="cryptoId"
      @close="closeAddBalance"
      @added="onAdded"
    />
  </MainLayout>
</template>

<style lang="scss">
  .cs-send-address {
    &__container {
      flex-grow: 1;
    }

    &__actions {
      width: 100%;
      max-width: 25rem;
      align-self: center;
    }
  }
</style>
