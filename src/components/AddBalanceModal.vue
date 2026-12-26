<script>
import { state, getCrypto, getPlatform, addFunds, ensurePrice } from '../lib/store.js';
import { randomDelay } from '../lib/delay.js';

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
  emits: ['close', 'added'],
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
  },
  watch: {
    show(value) {
      if (value) {
        this.amountValue = undefined;
        this.error = undefined;
        ensurePrice(this.cryptoId);
      }
    },
  },
  methods: {
    async submit() {
      if (this.isLoading) return;
      this.error = undefined;
      if (!this.amountValue || this.amountValue.value <= 0n) {
        this.error = this.$t('Amount must be greater than 0');
        return;
      }
      this.isLoading = true;
      try {
        await randomDelay(900, 1500);
        if (!this.show) return;
        addFunds(this.cryptoId, this.amountValue.toString());
      } catch (err) {
        console.error(err);
        this.error = this.$t('Something went wrong');
        this.isLoading = false;
        return;
      } finally {
        this.isLoading = false;
      }
      this.$emit('added');
    },
  },
};
</script>

<template>
  <CsModal
    :show="show"
    :title="$t('Add balance')"
    @close="$emit('close')"
  >
    <template v-if="crypto">
      <div class="cs-add-balance__crypto">
        <CsCryptoLogo
          class="cs-add-balance__logo"
          :crypto="crypto"
          :platform="platform"
        />
        <div class="cs-add-balance__crypto-info">
          <div class="cs-add-balance__name">
            {{ crypto.name }}
          </div>
          <div class="cs-add-balance__symbol">
            {{ crypto.symbol }}
          </div>
        </div>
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
          :disabled="!amountValue"
          @click="submit"
        >
          {{ $t('Add') }}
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
  .cs-add-balance {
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
  }
</style>
