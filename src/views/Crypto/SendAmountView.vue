<script>
import { cryptoSubtitle, formatCryptoAmount } from '../../lib/helpers.js';
import Amount from '../../lib/Amount.js';
import { randomDelay } from '../../lib/delay.js';
import { state, getCrypto, getPlatform, getHolding, ensurePrice } from '../../lib/store.js';
import {
  xmr,
  initXmrWallet,
  estimateXmrMax,
  validateXmrAmount,
} from '../../lib/xmr-wallet.js';

import CsButton from '../../components/CsButton.vue';
import CsFormAmountInput from '../../components/CsForm/CsFormAmountInput.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import MainLayout from '../../layouts/MainLayout.vue';

export default {
  components: {
    MainLayout,
    CsFormAmountInput,
    CsFormGroup,
    CsButton,
  },
  data() {
    return {
      amountValue: undefined,
      error: undefined,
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
    holding() {
      return getHolding(this.cryptoId);
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    price() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    subtitle() {
      if (!this.crypto) return '';
      return cryptoSubtitle({ crypto: this.crypto, platform: this.platform });
    },
    address() {
      return this.$route.query.address || '';
    },
    feeRate() {
      return this.$route.query.feeRate || 'default';
    },
    availableText() {
      if (!this.crypto) return '';
      if (this.isRealXmr) {
        const amount = xmr.available !== '0' ? xmr.available : xmr.balance;
        if (!amount || amount === '0') return '';
        return this.$t('Available: {amount} {symbol}', {
          amount: formatCryptoAmount(amount, this.crypto.decimals),
          symbol: this.crypto.symbol,
        });
      }
      if (!this.holding) return '';
      return this.$t('Available: {amount} {symbol}', {
        amount: formatCryptoAmount(this.holding.amount, this.crypto.decimals),
        symbol: this.crypto.symbol,
      });
    },
  },
  mounted() {
    if (!this.address || this.address === '123') {
      this.$router.replace({ name: 'crypto.send', params: { cryptoId: this.cryptoId } });
      return;
    }
    if (this.isRealXmr) {
      initXmrWallet().catch(() => {});
    }
    ensurePrice(this.cryptoId);
  },
  methods: {
    async setMax() {
      if (!this.crypto) return;
      this.error = undefined;
      if (this.isRealXmr) {
        const minDelay = randomDelay(400, 800);
        try {
          const max = await estimateXmrMax({ feeRate: this.feeRate, price: this.price });
          await minDelay;
          this.amountValue = Amount.fromString(max, this.crypto.decimals);
        } catch (err) {
          console.error(err);
          await minDelay;
          this.error = this.$t('Something went wrong');
        }
        return;
      }
      if (!this.holding) return;
      this.amountValue = Amount.fromString(this.holding.amount, this.crypto.decimals);
    },
    mapXmrError(err) {
      const symbol = this.crypto?.symbol || 'XMR';
      const amount = err?.amount?.toString ? formatCryptoAmount(err.amount.toString(), this.crypto?.decimals ?? 12) : '';
      switch (err?.name) {
        case 'SmallAmountError':
          return this.$t('Value is too small, minimum {amount} {symbol}', { amount, symbol });
        case 'BigAmountError':
          return this.$t('Value is too big, maximum {amount} {symbol} (incl. fee)', { amount, symbol });
        case 'BigAmountConfirmationPendingError':
          return this.$t('Some funds are temporarily unavailable. To send this transaction, you will need to wait for your pending transactions to be confirmed first. Available {amount} {symbol}', { amount, symbol });
        case 'InsufficientCoinForTransactionFeeError':
          return this.$t('Insufficient funds to pay the transaction fee. Required {amount} {symbol}', { amount, symbol });
        case 'InvalidAddressError':
        case 'EmptyAddressError':
          return this.$t('Invalid address');
        case 'DestinationEqualsSourceError':
          return this.$t('Destination address should not be equal source address');
        default:
          return null;
      }
    },
    async confirm() {
      if (this.isLoading) return;
      this.error = undefined;
      if (this.amountValue === undefined) {
        this.error = this.$t('Enter an amount');
        return;
      }
      if (this.amountValue.value <= 0n) {
        this.error = this.$t('Amount must be greater than 0');
        return;
      }
      if (this.isRealXmr) {
        this.isLoading = true;
        try {
          await validateXmrAmount({
            address: this.address,
            amount: this.amountValue.toString(),
            feeRate: this.feeRate,
            price: this.price,
          });
        } catch (err) {
          const message = this.mapXmrError(err);
          if (message) {
            this.error = message;
          } else {
            console.error(err);
            this.error = this.$t('Something went wrong');
          }
          this.isLoading = false;
          return;
        }
        this.isLoading = false;
      } else if (this.holding) {
        const balance = Amount.fromString(this.holding.amount, this.crypto.decimals);
        if (this.amountValue.value > balance.value) {
          this.error = this.$t('Amount exceeds your balance of {amount} {symbol}', {
            amount: formatCryptoAmount(this.holding.amount, this.crypto.decimals),
            symbol: this.crypto.symbol,
          });
          return;
        }
      }
      this.$router.push({
        name: 'crypto.send.confirm',
        params: { cryptoId: this.cryptoId },
        query: {
          address: this.address,
          feeRate: this.feeRate,
          amount: this.amountValue.toString(),
        },
      });
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Send {symbol}', { symbol: crypto?.symbol || '' })"
    :description="subtitle"
  >
    <CsFormGroup class="cs-send-amount__content">
      <CsFormAmountInput
        v-model="amountValue"
        :label="$t('Amount')"
        :error="error"
        :decimals="crypto.decimals"
        :symbol="crypto.symbol"
        :price="price"
        :currency="$currency"
        @update:modelValue="error = undefined"
      />
      <div
        v-if="availableText"
        class="cs-send-amount__available"
      >
        {{ availableText }}
      </div>
      <CsButton
        type="secondary"
        @click="setMax"
      >
        {{ $t('max') }}
      </CsButton>
    </CsFormGroup>

    <CsButton
      type="primary"
      :isLoading="isLoading"
      @click="confirm"
    >
      {{ $t('Continue') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-send-amount {
    &__content {
      flex-grow: 1;
    }

    &__available {
      @include text-sm;
      color: var(--color-secondary);
    }
  }
</style>
