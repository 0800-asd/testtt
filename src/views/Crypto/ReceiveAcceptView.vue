<script>
import { cryptoSubtitle } from '../../lib/helpers.js';
import { state, getCrypto, getPlatform } from '../../lib/store.js';
import { withMinDelay, randomDelay } from '../../lib/delay.js';
import { lookupMoneroTx } from '../../lib/monero.js';
import { acceptXmrTransaction, initXmrWallet } from '../../lib/xmr-wallet.js';

import CsButton from '../../components/CsButton.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import CsTransactionStatus from '../../components/CsTransactionStatus.vue';
import MainLayout from '../../layouts/MainLayout.vue';

export default {
  components: {
    MainLayout,
    CsButton,
    CsFormGroup,
    CsFormInput,
    CsTransactionStatus,
  },
  data() {
    return {
      txid: '',
      error: undefined,
      accepted: false,
      isLoading: false,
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
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
  },
  mounted() {
    if (this.isRealXmr) {
      initXmrWallet().catch(() => {});
    }
  },
  methods: {
    back() {
      if (window.history.state?.back) {
        this.$router.back();
      } else {
        this.$router.replace({ name: 'crypto.receive', params: { cryptoId: this.cryptoId } });
      }
    },
    async accept() {
      if (this.isLoading) return;
      this.error = undefined;
      const txid = this.txid.trim();
      if (!/^[0-9a-fA-F]{64}$/.test(txid)) {
        this.error = this.$t('Invalid transaction ID');
        return;
      }
      this.isLoading = true;
      try {
        if (this.isRealXmr) {
          await acceptXmrTransaction(txid);
          this.accepted = true;
          return;
        }
        if (this.cryptoId === 'monero@monero') {
          await withMinDelay(lookupMoneroTx(txid), 1500);
        } else {
          await randomDelay(1300, 2000);
        }
        this.accepted = true;
      } catch (err) {
        if (this.isRealXmr) {
          if (err.name === 'InvalidTransactionIDError') {
            this.error = this.$t('Invalid transaction ID');
          } else if (err.name === 'TransactionAlreadyAddedError') {
            this.error = this.$t('Transaction has already been accepted');
          } else if (err.name === 'UnknownTransactionError') {
            this.error = this.$t('Transaction not found or has less than 10 confirmations. Please wait 20 minutes and try again.');
          } else if (err.name === 'NotYourTransactionError') {
            this.error = this.$t("Not your transaction. It can't be accepted.");
          } else {
            console.error(err);
            this.error = this.$t('Something went wrong');
          }
        } else if (err.code === 'NOT_FOUND') {
          this.error = this.$t('Transaction not found or has less than 10 confirmations. Please wait 20 minutes and try again.');
        } else if (err.code === 'INVALID') {
          this.error = this.$t('Invalid transaction ID');
        } else {
          console.error(err);
          this.error = this.$t('Something went wrong');
        }
      } finally {
        this.isLoading = false;
      }
    },
    done() {
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
  },
};
</script>

<template>
  <CsTransactionStatus
    v-if="accepted"
    :title="$t('Accept transaction')"
    :header="$t('Transaction accepted')"
    :message="$t('Your transaction will appear in your history tab shortly.')"
    :onDone="done"
  />
  <MainLayout
    v-else
    :title="$t('Accept transaction')"
    :description="subtitle"
    :onBack="back"
  >
    <CsFormGroup class="cs-receive-accept__content">
      <CsFormInput
        v-model="txid"
        :label="$t('Transaction ID')"
        :error="error"
        :clear="true"
        @update:modelValue="error = undefined"
      />
    </CsFormGroup>
    <CsButton
      type="primary"
      :isLoading="isLoading"
      @click="accept"
    >
      {{ $t('Accept') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-receive-accept {
    &__content {
      flex-grow: 1;
    }
  }
</style>
