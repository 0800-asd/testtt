<script>
import { cryptoSubtitle, formatCryptoAmount } from '../../lib/helpers.js';
import Amount from '../../lib/Amount.js';
import { state, getCrypto, getPlatform, getHolding, ensurePrice } from '../../lib/store.js';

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
      if (!this.holding || !this.crypto) return '';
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
    ensurePrice(this.cryptoId);
  },
  methods: {
    setMax() {
      if (!this.holding || !this.crypto) return;
      this.amountValue = Amount.fromString(this.holding.amount, this.crypto.decimals);
      this.error = undefined;
    },
    confirm() {
      this.error = undefined;
      if (this.amountValue === undefined) {
        this.error = this.$t('Enter an amount');
        return;
      }
      if (this.amountValue.value <= 0n) {
        this.error = this.$t('Amount must be greater than 0');
        return;
      }
      if (this.holding) {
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
