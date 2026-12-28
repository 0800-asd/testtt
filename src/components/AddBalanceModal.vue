<script>
import { state, getCrypto, getPlatform, addFunds, ensurePrice } from '../lib/store.js';
import { randomDelay } from '../lib/delay.js';

import CsButton from './CsButton.vue';
import CsButtonGroup from './CsButtonGroup.vue';
import CsCryptoLogo from './CsCryptoLogo.vue';
import CsFormAmountInput from './CsForm/CsFormAmountInput.vue';
import CsFormElement from './CsForm/CsFormElement.vue';
import CsFormGroup from './CsForm/CsFormGroup.vue';
import CsFormSelect from './CsForm/CsFormSelect.vue';
import CsModal from './CsModal.vue';

export default {
  components: {
    CsButton,
    CsButtonGroup,
    CsCryptoLogo,
    CsFormAmountInput,
    CsFormElement,
    CsFormGroup,
    CsFormSelect,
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
      dateMode: 'now',
      exactDate: '',
      dateError: undefined,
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
    dateOptions() {
      return [
        { name: this.$t('Now'), value: 'now' },
        { name: this.$t('Random (days ago)'), value: 'random' },
        { name: this.$t('Exact date'), value: 'exact' },
      ];
    },
  },
  watch: {
    show(value) {
      if (value) {
        this.amountValue = undefined;
        this.error = undefined;
        this.dateMode = 'now';
        this.exactDate = '';
        this.dateError = undefined;
        ensurePrice(this.cryptoId);
      }
    },
  },
  methods: {
    resolveTimestamp() {
      if (this.dateMode === 'random') {
        const daysAgo = 2 + Math.floor(Math.random() * 4);
        const secondsAgo = 3 * 3600 + Math.floor(Math.random() * 20 * 3600) + Math.floor(Math.random() * 60);
        return Date.now() - daysAgo * 86400000 - secondsAgo * 1000;
      }
      if (this.dateMode === 'exact') {
        const parsed = this.exactDate ? new Date(this.exactDate).getTime() : NaN;
        if (!Number.isFinite(parsed) || parsed > Date.now() + 60000) {
          this.dateError = this.$t('Invalid date');
          return null;
        }
        return parsed;
      }
      return Date.now();
    },
    async submit() {
      if (this.isLoading) return;
      this.error = undefined;
      this.dateError = undefined;
      if (!this.amountValue || this.amountValue.value <= 0n) {
        this.error = this.$t('Amount must be greater than 0');
        return;
      }
      const timestamp = this.resolveTimestamp();
      if (timestamp === null) return;
      this.isLoading = true;
      try {
        await randomDelay(900, 1500);
        if (!this.show) return;
        addFunds(this.cryptoId, this.amountValue.toString(), { timestamp });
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
        <CsFormSelect
          v-model="dateMode"
          :options="dateOptions"
          :label="$t('Date')"
          @update:modelValue="dateError = undefined"
        />
        <CsFormElement
          v-if="dateMode === 'exact'"
          :label="$t('Exact date')"
          :error="dateError"
        >
          <input
            v-model="exactDate"
            class="cs-add-balance__date-input"
            type="datetime-local"
            step="60"
            dir="ltr"
            @input="dateError = undefined"
          >
        </CsFormElement>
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

    &__date-input {
      @include ellipsis;
      width: 100%;
      min-width: 0;
      flex: 1 1 auto;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--color-text);
      font-family: inherit;
      font-size: inherit;
      font-weight: inherit;
      letter-spacing: inherit;
      line-height: inherit;
    }
  }
</style>
