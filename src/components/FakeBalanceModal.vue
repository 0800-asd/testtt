<script>
import Amount from '../lib/Amount.js';
import { formatCryptoAmount } from '../lib/helpers.js';
import { randomDelay } from '../lib/delay.js';
import {
  state,
  getCrypto,
  getPlatform,
  getFakeBalance,
  setFakeBalance,
  ensurePrice,
} from '../lib/store.js';

import CsButton from './CsButton.vue';
import CsButtonGroup from './CsButtonGroup.vue';
import CsCryptoLogo from './CsCryptoLogo.vue';
import CsFormAmountInput from './CsForm/CsFormAmountInput.vue';
import CsFormGroup from './CsForm/CsFormGroup.vue';
import CsModal from './CsModal.vue';

export default {
  components: {
    CsButton,
    CsButtonGroup,
    CsCryptoLogo,
    CsFormAmountInput,
    CsFormGroup,
    CsModal,
  },
  props: {
    show: {
      type: Boolean,
      default: false,
    },
    cryptoId: {
      type: String,
      required: true,
    },
  },
  emits: ['close', 'saved'],
  data() {
    return {
      amountValue: undefined,
      error: undefined,
      isLoading: false,
    };
  },
  computed: {
    crypto() {
      return getCrypto(this.cryptoId);
    },
    platform() {
      return getPlatform(this.crypto);
    },
    price() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    currentFake() {
      if (!this.crypto) return '0';
      const fake = getFakeBalance(this.cryptoId);
      if (!fake || fake.startsWith('-')) return '0';
      return formatCryptoAmount(fake, this.crypto.decimals);
    },
  },
  watch: {
    show(value) {
      if (!value) return;
      this.error = undefined;
      this.isLoading = false;
      ensurePrice(this.cryptoId).catch(() => {});
      if (!this.crypto) {
        this.amountValue = undefined;
        return;
      }
      const fake = getFakeBalance(this.cryptoId);
      if (fake && fake !== '0' && !fake.startsWith('-')) {
        try {
          this.amountValue = Amount.fromString(fake, this.crypto.decimals);
        } catch {
          this.amountValue = undefined;
        }
      } else {
        this.amountValue = undefined;
      }
    },
  },
  methods: {
    async saveValue(value) {
      if (this.isLoading || !this.crypto) return;
      if (value === undefined || value < 0n) {
        this.error = this.$t('Invalid value');
        return;
      }
      this.isLoading = true;
      this.error = undefined;
      try {
        await randomDelay(600, 1000);
        if (!this.show) return;
        setFakeBalance(this.cryptoId, new Amount(value, this.crypto.decimals).toString());
      } catch (err) {
        console.error(err);
        this.error = this.$t('Something went wrong');
        this.isLoading = false;
        return;
      } finally {
        // isLoading se controla antes de emitir para evitar doble envío.
      }
      this.isLoading = false;
      this.$emit('saved');
    },
    submit() {
      if (this.isLoading) return;
      if (this.amountValue === undefined) {
        this.error = this.$t('Enter an amount');
        return;
      }
      this.saveValue(this.amountValue.value);
    },
    removeFunds() {
      this.saveValue(0n);
    },
  },
};
</script>

<template>
  <CsModal
    :show="show"
    :title="$t('Fake funds')"
    @close="$emit('close')"
  >
    <template v-if="crypto">
      <div class="cs-fake-balance__crypto">
        <CsCryptoLogo
          class="cs-fake-balance__logo"
          :crypto="crypto"
          :platform="platform"
        />
        <div class="cs-fake-balance__crypto-info">
          <div class="cs-fake-balance__name">
            {{ crypto.name }}
          </div>
          <div class="cs-fake-balance__symbol">
            {{ crypto.symbol }}
          </div>
        </div>
      </div>
      <div class="cs-fake-balance__current">
        {{ $t('Current fake funds: {amount} {symbol}', { amount: currentFake, symbol: crypto.symbol }) }}
      </div>
      <CsFormGroup>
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
      </CsFormGroup>
    </template>
    <template #footer>
      <CsButtonGroup>
        <CsButton
          type="primary"
          :isLoading="isLoading"
          :disabled="amountValue === undefined"
          @click="submit"
        >
          {{ $t('Save') }}
        </CsButton>
        <CsButton
          type="primary-link"
          :disabled="isLoading"
          @click="removeFunds"
        >
          {{ $t('Remove') }}
        </CsButton>
        <CsButton
          type="primary-link"
          @click="$emit('close')"
        >
          {{ $t('Cancel') }}
        </CsButton>
      </CsButtonGroup>
    </template>
  </CsModal>
</template>

<style lang="scss">
  .cs-fake-balance {
    &__crypto {
      display: flex;
      align-items: center;
      gap: var(--spacing-sm);
    }

    &__logo {
      width: var(--spacing-3xl);
      height: var(--spacing-3xl);
      flex-shrink: 0;
    }

    &__crypto-info {
      display: flex;
      flex-direction: column;
    }

    &__name {
      @include text-md;
      @include text-bold;
    }

    &__symbol {
      @include text-sm;
      color: var(--color-secondary);
    }

    &__current {
      @include text-sm;
      color: var(--color-secondary);
    }
  }
</style>
