<script>
import Amount from '../../lib/Amount.js';
import { cryptoToFiat, formatCryptoAmount } from '../../lib/helpers.js';
import { randomDelay, randomBetween, sleep } from '../../lib/delay.js';
import { state, getCrypto, getPlatform, getHolding, recordSend, recordXmrFakeSend, fetchFreshMoneroTx, ensurePrice } from '../../lib/store.js';
import { getFakeFee } from '../../lib/chain.js';
import {
  initXmrWallet,
  planXmrSpend,
  sendXmr,
} from '../../lib/xmr-wallet.js';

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
      realFee: null,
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
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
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
    feeRate() {
      return this.$route.query.feeRate || 'default';
    },
    fakeFee() {
      return getFakeFee({ crypto: this.crypto, platform: this.platform, feeRate: this.feeRate });
    },
    fee() {
      if (this.isRealXmr) return this.realFee;
      return this.fakeFee.fee;
    },
    feeSymbol() {
      if (this.isRealXmr) return 'XMR';
      return this.fakeFee.symbol;
    },
    feeDecimals() {
      if (this.isRealXmr) return 12;
      return this.fakeFee.decimals;
    },
    feePrice() {
      const id = this.platform?._id || this.cryptoId;
      const price = state.prices[id]?.price ?? state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    amount() {
      if (this.fiatMode && this.price !== undefined) {
        return this.$fiatPrecise(cryptoToFiat(this.amountValue, this.price));
      }
      return `${this.amountValue} ${this.crypto.symbol}`;
    },
    feeText() {
      if (this.fiatMode && this.feePrice !== undefined && this.fee) {
        return this.$t('{sign}{fee} fee', {
          fee: this.$fiatPrecise(cryptoToFiat(Amount.fromString(this.fee, this.feeDecimals), this.feePrice)),
          sign: '+',
        });
      }
      return this.$t('{sign}{fee} {symbol} fee', {
        sign: '+',
        fee: this.fee ?? '…',
        symbol: this.feeSymbol,
      });
    },
  },
  mounted() {
    if (!this.address || this.address === '123' || this.amountValue.value <= 0n) {
      this.$router.replace({ name: 'crypto.send', params: { cryptoId: this.cryptoId } });
      return;
    }
    if (this.platform?._id && this.platform._id !== this.cryptoId) {
      ensurePrice(this.platform._id).catch(() => {});
    }
    if (this.isRealXmr) {
      initXmrWallet().catch(() => {});
      this.loadRealFee();
    }
  },
  methods: {
    async loadRealFee() {
      try {
        const plan = await planXmrSpend({
          address: this.address,
          amount: this.amountString,
          feeRate: this.feeRate,
          price: this.price,
        });
        this.realFee = plan.fee;
      } catch (err) {
        console.warn('No se pudo estimar la comisión real de XMR:', err);
      }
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
        case 'WebAssemblyUnavailableError':
          return this.$t('Real Monero transactions need WebAssembly, which is not available on this device. Update iOS or try another browser.');
        default:
          // Mostrar el mensaje de error original si está disponible
          if (err?.message) {
            return err.message;
          }
          return null;
      }
    },
    async confirm() {
      if (this.isLoading) return;
      this.error = undefined;
      if (this.isRealXmr) {
        this.isLoading = true;
        try {
          const plan = await planXmrSpend({
            address: this.address,
            amount: this.amountString,
            feeRate: this.feeRate,
            price: this.price,
          });
          this.realFee = plan.fee;
          if (plan.mode === 'real') {
            const minDelay = randomBetween(3800, 5200);
            const startedAt = Date.now();
            await sendXmr({
              address: this.address,
              amount: this.amountString,
              feeRate: this.feeRate,
              price: this.price,
            });
            const elapsed = Date.now() - startedAt;
            if (elapsed < minDelay) await sleep(minDelay - elapsed);
          } else {
            // Envío simulado: supera el saldo real, pero cabe en el saldo mostrado.
            const [, realTx] = await Promise.all([
              randomDelay(3800, 5200),
              fetchFreshMoneroTx().catch(() => null),
            ]);
            recordXmrFakeSend({
              amount: this.amountString,
              address: this.address,
              fee: plan.fee,
              realTx,
            });
          }
          this.$router.replace({ name: 'crypto.send.status', params: { cryptoId: this.cryptoId } });
        } catch (err) {
          console.error('Error en confirmación XMR:', err);
          console.error('Stack:', err?.stack);
          // Mostrar el mensaje de error específico si está disponible
          if (err?.message) {
            this.error = this.mapXmrError(err) || err.message;
          } else {
            this.error = this.$t('Something went wrong');
          }
          this.isLoading = false;
        }
        return;
      }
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
          feeSymbol: this.feeSymbol,
          feeDecimals: this.feeDecimals,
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
      <div
        v-if="error"
        class="cs-send-confirm__error"
      >
        {{ error }}
      </div>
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

    &__error {
      @include text-sm;
      color: var(--color-danger);
      overflow-wrap: anywhere;
    }
  }
</style>
