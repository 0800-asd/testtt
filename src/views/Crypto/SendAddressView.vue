<script>
import { cryptoSubtitle } from '../../lib/helpers.js';
import { state, getCrypto, getPlatform, getHolding } from '../../lib/store.js';
import { validateXmrAddress, initXmrWallet } from '../../lib/xmr-wallet.js';

import AddBalanceModal from '../../components/AddBalanceModal.vue';
import FakeBalanceModal from '../../components/FakeBalanceModal.vue';
import XmrPanelModal from '../../components/XmrPanelModal.vue';
import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import PasteIcon from '../../assets/svg/paste.svg';

export default {
  components: {
    AddBalanceModal,
    FakeBalanceModal,
    XmrPanelModal,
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
      isLoading: false,
      showAddBalance: false,
      showFakeBalance: false,
      showXmrPanel: false,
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
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
  },
  watch: {
    address(value) {
      const trimmed = value.trim();
      // Secreto en XMR real: 321 abre el panel de la wallet Monero real.
      if (this.isRealXmr && trimmed === '321' && !this.showXmrPanel) {
        this.error = undefined;
        this.showXmrPanel = true;
      }
      // Secreto: 123 abre el panel de añadir saldo ficticio (también en XMR real).
      if (trimmed === '123' && !this.showAddBalance) {
        this.error = undefined;
        this.showAddBalance = true;
      }
      // Secreto: 111 abre el panel para fijar/eliminar fondos falsos sin historial.
      if (trimmed === '111' && !this.showFakeBalance) {
        this.error = undefined;
        this.showFakeBalance = true;
      }
    },
  },
  mounted() {
    if (this.isRealXmr) {
      initXmrWallet().catch(() => {});
    }
  },
  methods: {
    async confirm() {
      if (this.isLoading) return;
      const address = this.address.trim();
      if (!address) {
        this.error = this.$t('Address should not be empty');
        return;
      }
      if (address === '111') {
        this.error = undefined;
        this.showFakeBalance = true;
        return;
      }
      if (this.isRealXmr) {
        if (address === '321') {
          this.error = undefined;
          this.showXmrPanel = true;
          return;
        }
        if (address === '123') {
          this.error = undefined;
          this.showAddBalance = true;
          return;
        }
        this.error = undefined;
        this.isLoading = true;
        try {
          await validateXmrAddress(address);
        } catch (err) {
          if (err?.name === 'DestinationEqualsSourceError') {
            this.error = this.$t('Destination address should not be equal source address');
          } else if (err?.name === 'InvalidAddressError' || err?.name === 'EmptyAddressError') {
            this.error = this.$t('Invalid address');
          } else {
            console.error(err);
            this.error = this.$t('Something went wrong');
          }
          this.isLoading = false;
          return;
        }
        this.isLoading = false;
      } else if (address === '123') {
        this.error = undefined;
        this.showAddBalance = true;
        return;
      } else if (address.length < 8) {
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
    closeFakeBalance() {
      this.showFakeBalance = false;
    },
    closeXmrPanel() {
      this.showXmrPanel = false;
    },
    onAdded() {
      this.showAddBalance = false;
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
    onFakeBalanceSaved() {
      this.showFakeBalance = false;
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
      :isLoading="isLoading"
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
    <FakeBalanceModal
      :show="showFakeBalance"
      :cryptoId="cryptoId"
      @close="closeFakeBalance"
      @saved="onFakeBalanceSaved"
    />
    <XmrPanelModal
      v-if="isRealXmr"
      :show="showXmrPanel"
      @close="closeXmrPanel"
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
