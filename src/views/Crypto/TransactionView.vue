<script>
import Amount from '../../lib/Amount.js';
import { cryptoToFiat } from '../../lib/helpers.js';
import { state, getCrypto, getTransaction } from '../../lib/store.js';
import { getProviderInfo } from '../../lib/swap.js';
import { xmr } from '../../lib/xmr-wallet.js';

import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormTextareaReadonly from '../../components/CsForm/CsFormTextareaReadonly.vue';
import CsNavbar from '../../components/CsNavbar.vue';
import CsNavbarButton from '../../components/CsNavbarButton.vue';
import CsPoweredBy from '../../components/CsPoweredBy.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import ArrowDownIcon from '../../assets/svg/arrowDown.svg';
import ArrowLeftIcon from '../../assets/svg/arrowLeft.svg';

const EXPLORERS = {
  'monero@monero': (id) => `https://blockchair.com/monero/transaction/${id}`,
  'bitcoin@bitcoin': (id) => `https://mempool.space/tx/${id}`,
  'bitcoin-cash@bitcoin-cash': (id) => `https://blockchair.com/bitcoin-cash/transaction/${id}`,
  'litecoin@litecoin': (id) => `https://blockchair.com/litecoin/transaction/${id}`,
  'dogecoin@dogecoin': (id) => `https://blockchair.com/dogecoin/transaction/${id}`,
  'dash@dash': (id) => `https://blockchair.com/dash/transaction/${id}`,
  'zcash@zcash': (id) => `https://blockchair.com/zcash/transaction/${id}`,
  'ethereum@ethereum': (id) => `https://etherscan.io/tx/${id}`,
  'xrp@ripple': (id) => `https://xrpscan.com/tx/${id}`,
  'solana@solana': (id) => `https://solscan.io/tx/${id}`,
};

export default {
  components: {
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsFormGroup,
    CsFormTextareaReadonly,
    CsNavbar,
    CsNavbarButton,
    CsPoweredBy,
    ArrowDownIcon,
    ArrowLeftIcon,
  },
  data() {
    return {
      pressTimer: null,
    };
  },
  computed: {
    cryptoId() {
      return this.$route.params.cryptoId;
    },
    txid() {
      return this.$route.params.txid;
    },
    crypto() {
      return getCrypto(this.cryptoId);
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    transaction() {
      if (this.isRealXmr) {
        const real = xmr.transactions.find((tx) => tx.id === this.txid || tx.txid === this.txid);
        if (real) return real;
        return state.transactions.find((tx) => {
          return tx.cryptoId === 'monero@monero' && tx.xmrFake && (tx.id === this.txid || tx.txid === this.txid);
        }) || null;
      }
      return getTransaction(this.cryptoId, this.txid);
    },
    isRealTransaction() {
      return !!this.transaction?.real;
    },
    price() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    amount() {
      if (!this.transaction || !this.crypto) return '';
      return `${this.transaction.incoming ? '+' : '-'}${this.transaction.amount} ${this.crypto.symbol}`;
    },
    amountConverted() {
      if (!this.transaction || !this.crypto || this.price === undefined) return '';
      try {
        const amount = Amount.fromString(this.transaction.amount, this.crypto.decimals);
        return this.$fiat(Number(cryptoToFiat(amount, this.price)));
      } catch {
        return '';
      }
    },
    status() {
      if (!this.transaction) return '';
      if (this.transaction.exchangeStatus) {
        if (this.transaction.exchangeStatus === 'pending') return this.$t('Pending');
        if (this.transaction.exchangeStatus === 'exchanging') return this.$t('Exchanging');
        if (this.transaction.exchangeStatus === 'failed') return this.$t('Failed');
      }
      if (this.transaction.status === 'pending') {
        return this.$t('Pending confirmation ({confirmations})', {
          confirmations: `${this.transaction.confirmations ?? 0}/${this.transaction.minConfirmations ?? 10}`,
        });
      }
      return this.$d(this.transaction.timestamp, 'short');
    },
    isExchange() {
      if (!this.transaction) return false;
      return this.transaction.type === 'swap'
        || !!this.transaction.exchangeStatus
        || !!this.transaction.providerName
        || !!this.transaction.providerId;
    },
    swapText() {
      const tx = this.transaction;
      if (!tx) return '';
      const fromAmount = tx.swapFromAmount || '';
      const fromSymbol = tx.swapFromSymbol || '';
      let toAmount = tx.swapToAmount || tx.swapReceive || '';
      let toSymbol = tx.swapToSymbol || tx.swapTo || '';
      if (tx.incoming && !toAmount) {
        toAmount = tx.amount;
        toSymbol = this.crypto?.symbol || toSymbol;
      }
      if (fromAmount && toAmount && fromSymbol && toSymbol) {
        return `${fromAmount} ${fromSymbol} → ≈ ${toAmount} ${toSymbol}`;
      }
      return '';
    },
    providerInfo() {
      const tx = this.transaction;
      if (!tx) return null;
      if (tx.providerId) return getProviderInfo(tx.providerId);
      if (tx.providerName) {
        return {
          id: tx.providerId || '',
          name: tx.providerName,
          url: tx.providerUrl || '',
          logo: { light: '', dark: '' },
        };
      }
      return null;
    },
    exchangeStatusText() {
      const tx = this.transaction;
      if (!tx) return '';
      if (tx.exchangeStatus === 'pending') {
        return this.$t('Awaiting transaction confirmation.');
      }
      if (tx.exchangeStatus === 'exchanging') {
        return this.$t('Deposit has been received. Awaiting swap.');
      }
      if (tx.exchangeStatus === 'failed') {
        const exchange = this.providerInfo?.name || tx.providerName || '';
        return this.$t('Swap failed. Please contact {exchange}.', { exchange });
      }
      return '';
    },
    from() {
      if (!this.transaction) return '';
      if (this.transaction.from === 'stealth') return this.$t('Stealth address');
      return this.transaction.from;
    },
    explorerUrl() {
      if (!this.transaction) return '';
      const fn = EXPLORERS[this.cryptoId];
      if (fn) return fn(this.transaction.txid);
      return `https://blockchair.com/search?q=${encodeURIComponent(this.transaction.txid)}`;
    },
  },
  methods: {
    goBack() {
      this.$router.replace({ name: 'crypto.history', params: { cryptoId: this.cryptoId } });
    },
    edit() {
      this.$router.push({
        name: 'crypto.history.edit',
        params: { cryptoId: this.cryptoId, txid: this.txid },
      });
    },
    // Gesto oculto: mantener pulsado el importe (~0,7 s) abre la edición.
    // Las transacciones reales de Monero no se editan (sus datos vienen de la blockchain).
    startPress() {
      if (this.isRealTransaction) return;
      this.endPress();
      this.pressTimer = setTimeout(() => {
        this.pressTimer = null;
        this.edit();
      }, 700);
    },
    endPress() {
      if (this.pressTimer) {
        clearTimeout(this.pressTimer);
        this.pressTimer = null;
      }
    },
  },
  mounted() {
    if (!this.transaction) {
      this.$router.replace({ name: 'crypto.history', params: { cryptoId: this.cryptoId } });
    }
  },
  beforeUnmount() {
    this.endPress();
  },
};
</script>

<template>
  <MainLayout :title="$t('Transaction')">
    <template #navbar>
      <CsNavbar :title="$t('Transaction')">
        <template #left>
          <CsNavbarButton
            :title="$t('Back')"
            :aria-label="$t('Back')"
            @click="goBack"
          >
            <ArrowLeftIcon class="rtl-mirror" />
          </CsNavbarButton>
        </template>
      </CsNavbar>
    </template>
    <template v-if="transaction">
      <div class="cs-transaction__header">
        <div
          class="cs-transaction__amount-crypto"
          :class="{
            'cs-transaction__amount-crypto--positive': transaction.incoming,
            'cs-transaction__amount-crypto--negative': !transaction.incoming,
          }"
          dir="ltr"
          @pointerdown="startPress"
          @pointerup="endPress"
          @pointerleave="endPress"
          @pointercancel="endPress"
          @contextmenu.prevent
        >
          {{ amount }}
        </div>
        <div
          v-if="amountConverted"
          class="cs-transaction__amount-fiat"
          dir="ltr"
        >
          {{ amountConverted }}
        </div>
        <div class="cs-transaction__status">
          {{ status }}
        </div>
        <template v-if="isExchange && swapText">
          <ArrowDownIcon
            class="cs-transaction__swap-arrow"
            :class="{ 'cs-transaction__swap-arrow--up': transaction.incoming }"
          />
          <div
            class="cs-transaction__swap-amount"
            dir="ltr"
          >
            {{ swapText }}
          </div>
          <div
            v-if="exchangeStatusText"
            class="cs-transaction__status"
            :class="{ 'cs-transaction__status--danger': transaction.exchangeStatus === 'failed' }"
          >
            {{ exchangeStatusText }}
          </div>
        </template>
      </div>

      <CsFormGroup class="cs-transaction__info">
        <CsFormTextareaReadonly
          v-if="transaction.incoming && !isExchange"
          :label="$t('From')"
          :value="from"
        />
        <CsFormTextareaReadonly
          v-if="!transaction.incoming && transaction.to"
          :label="$t('Recipient')"
          :value="transaction.to"
        />
        <CsFormTextareaReadonly
          v-if="transaction.fee && transaction.fee !== '0'"
          :label="$t('Fee')"
          :value="`${transaction.fee} ${transaction.feeSymbol || crypto?.symbol || ''}`"
        />
        <CsFormTextareaReadonly
          :label="$t('Transaction ID')"
          :value="transaction.txid"
        />
        <CsButton
          type="primary-link"
          @click="$safeOpen(explorerUrl)"
        >
          {{ $t('View in Block Explorer') }}
        </CsButton>
      </CsFormGroup>
      <CsButtonGroup v-if="providerInfo?.name">
        <CsButton
          v-if="providerInfo.url"
          type="primary-light"
          @click="$safeOpen(providerInfo.url)"
        >
          {{ $t('Contact {exchange}', { exchange: providerInfo.name }) }}
        </CsButton>
        <CsPoweredBy :powered="providerInfo" />
      </CsButtonGroup>
    </template>
  </MainLayout>
</template>

<style lang="scss">
  .cs-transaction {
    &__header {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--spacing-2xs);
      text-align: center;
    }

    &__amount-crypto {
      @include text-lg;
      @include ellipsis;
      width: 100%;
      user-select: none;
      -webkit-touch-callout: none;

      &--positive {
        color: var(--color-primary);
      }

      &--negative {
        color: var(--color-danger);
      }
    }

    &__amount-fiat {
      @include text-sm;
      @include ellipsis;
      width: 100%;
      color: var(--color-secondary);
    }

    &__status {
      @include text-sm;
      color: var(--color-secondary);

      &--danger {
        color: var(--color-danger);
      }
    }

    &__swap-arrow {
      width: var(--spacing-xl);
      height: var(--spacing-xl);

      &--up {
        transform: rotate(180deg);
      }
    }

    &__swap-amount {
      @include text-md;
      @include text-bold;
      width: 100%;
      overflow-wrap: anywhere;
    }

    &__info {
      flex-grow: 1;
    }
  }
</style>
