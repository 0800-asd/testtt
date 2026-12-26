<script>
import Amount from '../../lib/Amount.js';
import { cryptoSubtitle, cryptoToFiat, formatCryptoAmount } from '../../lib/helpers.js';
import { utils } from '../../lib/utils.js';
import { randomDelay } from '../../lib/delay.js';
import {
  state,
  getCrypto,
  getPlatform,
  getHolding,
  getAddableCryptos,
  ensurePrice,
  swapFunds,
  fetchFreshMoneroTx,
} from '../../lib/store.js';

import CsButton from '../../components/CsButton.vue';
import CsFormAmountInput from '../../components/CsForm/CsFormAmountInput.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormSelect from '../../components/CsForm/CsFormSelect.vue';
import CsTransactionStatus from '../../components/CsTransactionStatus.vue';
import MainLayout from '../../layouts/MainLayout.vue';

export default {
  components: {
    MainLayout,
    CsButton,
    CsFormGroup,
    CsFormAmountInput,
    CsFormSelect,
    CsTransactionStatus,
  },
  data() {
    return {
      amountValue: undefined,
      targetId: '',
      errors: {
        amount: undefined,
        to: undefined,
      },
      done: false,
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
    holding() {
      return getHolding(this.cryptoId);
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    priceFrom() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    targets() {
      return getAddableCryptos()
        .filter((item) => item.type === 'coin' && item._id !== this.cryptoId && item.coingecko?.id)
        .filter((item) => !(state.realXmr && item._id === 'monero@monero'))
        .sort((a, b) => (a.meta?.rank || Infinity) - (b.meta?.rank || Infinity));
    },
    target() {
      return this.targets.find((item) => item._id === this.targetId);
    },
    priceTo() {
      if (!this.targetId) return undefined;
      const price = state.prices[this.targetId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    options() {
      return this.targets.map((item) => ({
        name: `${item.name} (${item.symbol})`,
        value: item._id,
      }));
    },
    estimate() {
      if (!this.amountValue || this.amountValue.value <= 0n) return undefined;
      if (!this.target || this.priceFrom === undefined || this.priceTo === undefined || !this.priceTo) return undefined;
      try {
        const fiat = utils.atomToFiat(this.amountValue.value, this.priceFrom, this.crypto.decimals);
        const atom = utils.fiatToAtom(fiat, this.priceTo, this.target.decimals);
        return new Amount(atom, this.target.decimals);
      } catch {
        return undefined;
      }
    },
    estimateFiat() {
      if (!this.estimate || this.priceTo === undefined) return undefined;
      try {
        return Number(cryptoToFiat(this.estimate, this.priceTo));
      } catch {
        return undefined;
      }
    },
    availableText() {
      if (!this.holding || !this.crypto) return '';
      return this.$t('Available: {amount} {symbol}', {
        amount: formatCryptoAmount(this.holding.amount, this.crypto.decimals),
        symbol: this.crypto.symbol,
      });
    },
  },
  watch: {
    targetId(value) {
      if (value) ensurePrice(value);
      this.errors.to = undefined;
    },
  },
  mounted() {
    ensurePrice(this.cryptoId);
    ensurePrice('bitcoin@bitcoin');
  },
  methods: {
    setMax() {
      if (!this.holding || !this.crypto) return;
      this.amountValue = Amount.fromString(this.holding.amount, this.crypto.decimals);
      this.errors.amount = undefined;
    },
    async confirm() {
      if (this.isLoading) return;
      if (this.isRealXmr) {
        this.errors.amount = this.$t('Swap is not available for the real Monero wallet yet.');
        return;
      }
      this.errors = { amount: undefined, to: undefined };
      if (!this.amountValue || this.amountValue.value <= 0n) {
        this.errors.amount = this.$t('Invalid value');
        return;
      }
      if (this.holding) {
        const balance = Amount.fromString(this.holding.amount, this.crypto.decimals);
        if (this.amountValue.value > balance.value) {
          this.errors.amount = this.$t('Amount exceeds your balance of {amount} {symbol}', {
            amount: formatCryptoAmount(this.holding.amount, this.crypto.decimals),
            symbol: this.crypto.symbol,
          });
          return;
        }
      }
      if (!this.targetId) {
        this.errors.to = this.$t('Please select a crypto to swap');
        return;
      }
      if (!this.estimate) {
        this.errors.amount = this.$t('Something went wrong');
        return;
      }
      this.isLoading = true;
      try {
        const [, realTx] = await Promise.all([
          randomDelay(3200, 4400),
          this.cryptoId === 'monero@monero'
            ? fetchFreshMoneroTx().catch(() => null)
            : Promise.resolve(null),
        ]);
        swapFunds(this.cryptoId, this.targetId, this.amountValue.toString(), this.estimate.toString(), realTx);
        this.done = true;
      } catch (err) {
        console.error(err);
        this.errors.amount = this.$t('Something went wrong');
      } finally {
        this.isLoading = false;
      }
    },
    finish() {
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
  },
};
</script>

<template>
  <CsTransactionStatus
    v-if="done"
    :title="$t('Swap {symbol}', { symbol: crypto?.symbol || '' })"
    :onDone="finish"
  />
  <MainLayout
    v-else
    :title="$t('Swap {symbol}', { symbol: crypto?.symbol || '' })"
    :description="subtitle"
  >
    <div
      v-if="isRealXmr"
      class="cs-swap__notice"
    >
      {{ $t('Swap is not available for the real Monero wallet yet.') }}
    </div>
    <CsFormGroup>
      <CsFormAmountInput
        v-model="amountValue"
        :label="$t('Amount')"
        :error="errors.amount"
        :decimals="crypto.decimals"
        :symbol="crypto.symbol"
        :price="priceFrom"
        :currency="$currency"
        @update:modelValue="errors.amount = undefined"
      />
      <div
        v-if="availableText"
        class="cs-swap__available"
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

    <CsFormGroup class="cs-swap__growing-group">
      <CsFormSelect
        v-model="targetId"
        :options="options"
        :label="$t('To')"
        :error="errors.to"
      />
      <div
        v-if="target"
        class="cs-swap__estimate"
      >
        <div class="cs-swap__estimate-label">
          {{ $t('You receive') }}
        </div>
        <div
          class="cs-swap__estimate-value"
          dir="ltr"
        >
          ≈ {{ estimate ? `${estimate} ${target.symbol}` : '…' }}
        </div>
        <div
          v-if="estimateFiat !== undefined"
          class="cs-swap__estimate-fiat"
          dir="ltr"
        >
          {{ $fiat(estimateFiat) }}
        </div>
      </div>
    </CsFormGroup>

    <CsButton
      type="primary"
      :isLoading="isLoading"
      @click="confirm"
    >
      {{ $t('Swap') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-swap {
    &__notice {
      @include text-sm;
      padding: var(--spacing-md);
      border-radius: 0.625rem;
      background-color: var(--color-secondary-light);
      color: var(--color-secondary);
    }

    &__available {
      @include text-sm;
      color: var(--color-secondary);
    }

    &__growing-group {
      flex-grow: 1;
    }

    &__estimate {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-2xs);
    }

    &__estimate-label {
      @include text-sm;
      color: var(--color-secondary);
    }

    &__estimate-value {
      @include text-md;
      @include text-bold;
    }

    &__estimate-fiat {
      @include text-sm;
      color: var(--color-secondary);
    }
  }
</style>
