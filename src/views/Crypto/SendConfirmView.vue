<script>
import Amount from '../../lib/Amount.js';
import { cryptoToFiat } from '../../lib/helpers.js';
import { randomDelay } from '../../lib/delay.js';
import { state, getCrypto, getPlatform, getHolding, recordSend, fetchFreshMoneroTx } from '../../lib/store.js';

import CsButton from '../../components/CsButton.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormTextareaReadonly from '../../components/CsForm/CsFormTextareaReadonly.vue';
import CsTokenInfo from '../../components/CsTokenInfo.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import ArrowDownIcon from '../../assets/svg/arrowDown.svg';

export default {
  components: {
    MainLayout,
    CsButton,
    CsFormGroup,
    CsFormTextareaReadonly,
    CsTokenInfo,
    ArrowDownIcon,
  },
  data() {
    return {
      isLoading: false,
      fiatMode: false,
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
    address() {
      return this.$route.query.address || '';
    },
    amountString() {
      return this.$route.query.amount || '0';
    },
    amountValue() {
      if (!this.crypto) return new Amount(0n, 8);
      try {
        return Amount.fromString(this.amountString, this.crypto.decimals);
      } catch {
        return new Amount(0n, this.crypto.decimals);
      }
    },
    price() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    fee() {
      return this.$route.query.feeRate === 'fast' ? '0.00002468' : '0.00001234';
    },
    amount() {
      if (this.fiatMode && this.price !== undefined) {
        return this.$fiatPrecise(cryptoToFiat(this.amountValue, this.price));
      }
      return `${this.amountValue} ${this.crypto.symbol}`;
    },
    feeText() {
      if (this.fiatMode && this.price !== undefined) {
        return this.$t('{sign}{fee} fee', {
          fee: this.$fiatPrecise(cryptoToFiat(Amount.fromString(this.fee, this.crypto.decimals), this.price)),
          sign: '+',
        });
      }
      return this.$t('{sign}{fee} {symbol} fee', {
        sign: '+',
        fee: this.fee,
        symbol: this.crypto.symbol,
      });
    },
  },
  mounted() {
    if (!this.address || this.address === '123' || this.amountValue.value <= 0n) {
      this.$router.replace({ name: 'crypto.send', params: { cryptoId: this.cryptoId } });
    }
  },
  methods: {
    async confirm() {
      if (this.isLoading) return;
      const holding = getHolding(this.cryptoId);
      if (!holding) {
        this.$router.replace({ name: 'crypto.send', params: { cryptoId: this.cryptoId } });
        return;
      }
      this.isLoading = true;
      try {
        // Tiempo de espera realista + búsqueda de una TXID real para Monero.
        const [, realTx] = await Promise.all([
          randomDelay(3800, 5200),
          this.cryptoId === 'monero@monero'
            ? fetchFreshMoneroTx().catch(() => null)
            : Promise.resolve(null),
        ]);
        recordSend(this.cryptoId, {
          amount: this.amountValue.toString(),
          address: this.address,
          fee: this.fee,
          realTx,
        });
        this.$router.replace({ name: 'crypto.send.status', params: { cryptoId: this.cryptoId } });
      } catch (err) {
        console.error(err);
        this.isLoading = false;
      }
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Confirm transaction')">
    <CsTokenInfo
      class="cs-send-confirm__info"
      :crypto="crypto"
      :platform="platform"
      :title="amount"
      :subtitles="[feeText]"
      @click="fiatMode = !fiatMode"
    />
    <ArrowDownIcon class="cs-send-confirm__arrow" />
    <CsFormGroup class="cs-send-confirm__content">
      <CsFormTextareaReadonly
        :value="address"
        :label="$t('Wallet address')"
      />
    </CsFormGroup>
    <CsButton
      type="primary"
      :isLoading="isLoading"
      @click="confirm"
    >
      {{ $t('Confirm') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-send-confirm {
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
