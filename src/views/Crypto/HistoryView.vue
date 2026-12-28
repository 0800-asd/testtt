<script>
import { cryptoToFiat } from '../../lib/helpers.js';
import { withMinDelay } from '../../lib/delay.js';
import Amount from '../../lib/Amount.js';
import {
  state,
  getCrypto,
  ensureFabricatedTxAsync,
  ensurePrice,
  refreshPrices,
} from '../../lib/store.js';
import { xmr, initXmrWallet, refreshXmrWallet } from '../../lib/xmr-wallet.js';

import CsLoader from '../../components/CsLoader.vue';
import CsNavbar from '../../components/CsNavbar.vue';
import CsNavbarButton from '../../components/CsNavbarButton.vue';
import CsRefreshButton from '../../components/CsRefreshButton.vue';
import SmartLayout from '../../layouts/SmartLayout.vue';

import ArrowLeftIcon from '../../assets/svg/arrowLeft.svg';

export default {
  components: {
    SmartLayout,
    CsLoader,
    CsNavbar,
    CsNavbarButton,
    CsRefreshButton,
    ArrowLeftIcon,
  },
  data() {
    return {
      isLoading: true,
    };
  },
  computed: {
    cryptoId() {
      return this.$route.params.cryptoId;
    },
    crypto() {
      return getCrypto(this.cryptoId);
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    items() {
      if (this.isRealXmr) {
        const fake = state.transactions.filter((tx) => tx.cryptoId === 'monero@monero' && tx.xmrFake);
        return [...xmr.transactions, ...fake].sort((a, b) => b.timestamp - a.timestamp);
      }
      return state.transactions
        .filter((tx) => tx.cryptoId === this.cryptoId)
        .sort((a, b) => b.timestamp - a.timestamp);
    },
    price() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    decimals() {
      return this.crypto?.decimals ?? 8;
    },
  },
  mounted() {
    this.load();
  },
  methods: {
    async load() {
      this.isLoading = true;
      try {
        if (this.isRealXmr) {
          await withMinDelay(Promise.all([
            initXmrWallet().then(() => refreshXmrWallet()).catch(() => {}),
            ensurePrice(this.cryptoId),
          ]), 1000);
        } else {
          await withMinDelay(Promise.all([
            ensureFabricatedTxAsync(this.cryptoId),
            ensurePrice(this.cryptoId),
          ]), 1000);
        }
      } finally {
        this.isLoading = false;
      }
    },
    async refresh() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        if (this.isRealXmr) {
          await withMinDelay(Promise.all([
            refreshPrices(),
            refreshXmrWallet(),
            ensurePrice(this.cryptoId),
          ]), 1300);
        } else {
          await withMinDelay(Promise.all([
            refreshPrices(),
            ensureFabricatedTxAsync(this.cryptoId),
            ensurePrice(this.cryptoId),
          ]), 1300);
        }
      } finally {
        this.isLoading = false;
      }
    },
    status(item) {
      if (item.status === 'failed') {
        return this.$t('Transaction failed');
      }
      if (item.type === 'swap' && item.exchangeStatus) {
        if (item.exchangeStatus === 'pending') return this.$t('Pending');
        if (item.exchangeStatus === 'exchanging') return this.$t('Exchanging');
        if (item.exchangeStatus === 'failed') return this.$t('Failed');
      }
      if (item.status === 'pending') {
        return this.$t('Pending {confirmations}', {
          confirmations: `${item.confirmations ?? 0}/${item.minConfirmations ?? 10}`,
        });
      }
      const isCurrentYear = (new Date(item.timestamp)).getFullYear() === (new Date()).getFullYear();
      return this.$d(item.timestamp, isCurrentYear ? 'shortCurrentYear' : 'short');
    },
    fiat(item) {
      if (this.price === undefined) return '';
      try {
        const amount = Amount.fromString(item.amount, this.decimals);
        return this.$fiat(Number(cryptoToFiat(amount, this.price)));
      } catch {
        return '';
      }
    },
    goBack() {
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
    open(item) {
      this.$router.push({
        name: 'crypto.history.transaction',
        params: { cryptoId: this.cryptoId, txid: item.id },
      });
    },
  },
};
</script>

<template>
  <SmartLayout
    :isLoading="isLoading"
    @refresh="refresh"
  >
    <template #navbar>
      <CsNavbar :title="$t('History')">
        <template #left>
          <CsNavbarButton
            :title="$t('Back')"
            :aria-label="$t('Back')"
            @click="goBack"
          >
            <ArrowLeftIcon class="rtl-mirror" />
          </CsNavbarButton>
        </template>
        <template #right>
          <CsRefreshButton
            :isLoading="isLoading"
            @click="refresh"
          />
        </template>
      </CsNavbar>
    </template>

    <div class="cs-history">
      <CsLoader
        v-if="isLoading"
        class="cs-history__loader"
      />
      <div
        v-else-if="items.length"
        class="cs-history__transactions"
      >
        <div
          v-for="item in items"
          :key="item.id"
          class="cs-history-row"
          @click="open(item)"
        >
          <div class="cs-history-row__title">
            <div class="cs-history-row__description">
              {{ item.type === 'swap' ? (item.incoming ? $t('Swapped from {symbol}', { symbol: item.swapFrom || '' }) : $t('Swapped to {symbol}', { symbol: item.swapTo || '' })) : (item.incoming ? $t('Received') : $t('Sent')) }}
            </div>
            <div
              class="cs-history-row__amount-crypto"
              :class="{
                'cs-history-row__amount-crypto--positive': item.incoming,
                'cs-history-row__amount-crypto--negative': !item.incoming,
              }"
              dir="ltr"
            >
              {{ item.incoming ? '+' : '-' }}{{ item.amount }} {{ crypto?.symbol }}
            </div>
          </div>
          <div class="cs-history-row__subtitle">
            <div class="cs-history-row__status">
              {{ status(item) }}
            </div>
            <div
              v-if="price !== undefined"
              class="cs-history-row__amount-fiat"
              dir="ltr"
            >
              {{ fiat(item) }}
            </div>
          </div>
        </div>
      </div>

      <div
        v-else
        class="cs-history__empty"
      >
        {{ $t('You do not have any transactions yet.') }}
      </div>
    </div>
  </SmartLayout>
</template>

<style lang="scss">
  .cs-history {
    display: flex;
    flex-direction: column;
    gap: var(--spacing-md);

    &__loader {
      padding: var(--spacing-2xl) 0;
    }

    &__empty {
      @include text-md;
    }

    &__transactions {
      display: flex;
      flex-direction: column;
      margin-right: calc(-1 * var(--spacing-sm));
      margin-left: calc(-1 * var(--spacing-sm));
      gap: var(--spacing-2xs);
    }
  }

  .cs-history-row {
    padding: var(--spacing-md) var(--spacing-sm);
    border-radius: 0.625rem;
    cursor: pointer;

    @include hover {
      background-color: var(--color-secondary-light);
    }

    &:active {
      background-color: var(--color-secondary-light);
    }

    &__title {
      @include text-md;
      display: flex;
      justify-content: space-between;
      gap: var(--spacing-sm);
    }

    &__subtitle {
      @include text-sm;
      display: flex;
      justify-content: space-between;
      color: var(--color-secondary);
      gap: var(--spacing-sm);
    }

    &__description {
      flex-shrink: 0;
    }

    &__amount-crypto {
      flex-shrink: 1;
      @include ellipsis;

      &--positive {
        color: var(--color-primary);
      }

      &--negative {
        color: var(--color-danger);
      }
    }

    &__status {
      flex-shrink: 0;
    }

    &__amount-fiat {
      flex-shrink: 1;
      @include ellipsis;
    }
  }
</style>
