<script>
import Amount from '../lib/Amount.js';
import { cryptoToFiat } from '../lib/helpers.js';

import CsButton from './CsButton.vue';
import CsButtonGroup from './CsButtonGroup.vue';
import CsFormGroup from './CsForm/CsFormGroup.vue';
import CsFormTextareaReadonly from './CsForm/CsFormTextareaReadonly.vue';
import CsPoweredBy from './CsPoweredBy.vue';
import CsTokenInfo from './CsTokenInfo.vue';

import ArrowDownIcon from '../assets/svg/arrowDown.svg';
import WalletSmallIcon from '../assets/svg/walletSmall.svg';

export default {
  components: {
    CsButton,
    CsButtonGroup,
    CsFormGroup,
    CsFormTextareaReadonly,
    CsPoweredBy,
    CsTokenInfo,
    ArrowDownIcon,
    WalletSmallIcon,
  },
  props: {
    transaction: {
      type: Object,
      default() {
        return {};
      },
    },
    powered: {
      type: Object,
      default: undefined,
    },
    isLoading: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['confirm'],
  data() {
    return {
      fiatMode: false,
    };
  },
  computed: {
    crypto() {
      return this.transaction.crypto || this.$wallet?.crypto;
    },
    platform() {
      return this.transaction.platform || this.$wallet?.platform;
    },
    amount() {
      if (this.fiatMode && this.transaction.price !== undefined) {
        try {
          return this.$fiatPrecise(cryptoToFiat(Amount.fromString(String(this.transaction.amount), this.crypto.decimals), this.transaction.price));
        } catch {}
      }
      return `${this.transaction.amount} ${this.crypto?.symbol || ''}`;
    },
    fee() {
      if (!this.transaction.fee || this.transaction.fee === '0') return '';
      if (this.fiatMode && this.transaction.pricePlatform !== undefined) {
        try {
          const feeAmount = Amount.fromString(String(this.transaction.fee), this.transaction.feeDecimals ?? 12);
          return this.$t('{sign}{fee} fee', {
            fee: this.$fiatPrecise(cryptoToFiat(feeAmount, this.transaction.pricePlatform)),
            sign: '+',
          });
        } catch {}
      }
      return this.$t('{sign}{fee} {symbol} fee', {
        sign: '+',
        fee: this.transaction.fee,
        symbol: this.transaction.feeSymbol || this.platform?.symbol || '',
      });
    },
    amountTo() {
      const to = this.transaction.to;
      if (!to?.crypto) return '';
      if (this.fiatMode && this.transaction.priceTo !== undefined) {
        try {
          const amount = Amount.fromString(String(this.transaction.amountTo), to.crypto.decimals);
          return `≈\u00a0${this.$fiatPrecise(cryptoToFiat(amount, this.transaction.priceTo))}`;
        } catch {}
      }
      return `≈\u00a0${this.transaction.amountTo} ${to.crypto.symbol}`;
    },
    isYourWallet() {
      return this.transaction.address === 'your wallet';
    },
  },
};
</script>

<template>
  <CsTokenInfo
    class="&__info"
    :crypto="crypto"
    :platform="platform"
    :title="amount"
    :subtitles="fee ? [fee] : []"
    @click="fiatMode = !fiatMode"
  />
  <ArrowDownIcon class="&__arrow" />
  <CsTokenInfo
    v-if="transaction.exchange === true && transaction.to?.crypto"
    class="&__info"
    :crypto="transaction.to.crypto"
    :platform="transaction.to.platform"
    :title="amountTo"
    @click="fiatMode = !fiatMode"
  />
  <CsFormGroup class="&__content">
    <CsFormTextareaReadonly
      v-if="isYourWallet"
      :value="$t('Your wallet')"
      :label="$t('Wallet address')"
      :inheritDir="false"
    >
      <template #before>
        <WalletSmallIcon />
      </template>
    </CsFormTextareaReadonly>
    <template v-else>
      <CsFormTextareaReadonly
        v-if="transaction.alias"
        :value="transaction.alias"
        :label="$t('Alias')"
      />
      <CsFormTextareaReadonly
        :value="transaction.address"
        :label="$t('Wallet address')"
      />
    </template>
    <CsFormTextareaReadonly
      v-if="transaction.extraId"
      :value="transaction.extraId"
      :label="$t('Extra ID')"
    />
  </CsFormGroup>
  <CsButtonGroup>
    <CsButton
      type="primary"
      :isLoading="isLoading"
      @click="$emit('confirm')"
    >
      {{ $t('Confirm') }}
    </CsButton>
    <CsPoweredBy
      v-if="powered"
      :powered="powered"
    />
  </CsButtonGroup>
</template>

<style lang="scss">
  .#{ $filename } {
    &__info {
      cursor: pointer;
    }

    &__arrow {
      width: var(--spacing-xl);
      height: var(--spacing-xl);
      align-self: center;
    }

    &__content {
      flex-grow: 1;
    }
  }
</style>
