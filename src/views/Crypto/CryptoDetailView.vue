<script>
import { cryptoSubtitleWithSymbol } from '../../lib/helpers.js';
import { withMinDelay } from '../../lib/delay.js';
import { state, refreshPrices, getChartData, removeHolding } from '../../lib/store.js';
import { refreshXmrWallet } from '../../lib/xmr-wallet.js';

import CsNavbar from '../../components/CsNavbar.vue';
import CsNavbarButton from '../../components/CsNavbarButton.vue';
import CsPriceChart from '../../components/CsPriceChart/CsPriceChart.vue';
import CsRefreshButton from '../../components/CsRefreshButton.vue';
import SmartLayout from '../../layouts/SmartLayout.vue';

import CryptoIndexActions from './Index/CryptoIndexActions.vue';
import CryptoIndexBalance from './Index/CryptoIndexBalance.vue';
import CryptoIndexConfirmRemove from './Index/CryptoIndexConfirmRemove.vue';
import CryptoIndexDropdownMenu from './Index/CryptoIndexDropdownMenu.vue';
import CryptoIndexPrice from './Index/CryptoIndexPrice.vue';
import CryptoIndexTools from './Index/CryptoIndexTools.vue';

import ArrowLeftIcon from '../../assets/svg/arrowLeft.svg';

export default {
  components: {
    CryptoIndexActions,
    CryptoIndexBalance,
    CryptoIndexConfirmRemove,
    CryptoIndexDropdownMenu,
    CryptoIndexPrice,
    CryptoIndexTools,
    SmartLayout,
    CsPriceChart,
    CsNavbar,
    CsNavbarButton,
    CsRefreshButton,
    ArrowLeftIcon,
  },
  data() {
    return {
      period: '1D',
      chartPoint: undefined,
      chartSeries: [],
      isLoadingChart: true,
      chartError: false,
      showConfirmRemove: false,
      isLoading: false,
    };
  },
  computed: {
    subtitleWithSymbol() {
      return this.$wallet ? cryptoSubtitleWithSymbol(this.$wallet) : '';
    },
    price() {
      return this.market?.price || 0;
    },
    change() {
      return this.market?.change?.[this.period] / 100 || 0;
    },
    isRealXmr() {
      return state.realXmr && this.$wallet?.crypto._id === 'monero@monero';
    },
    market() {
      return this.$cryptos.find((item) => {
        return item.crypto._id === this.$wallet?.crypto._id;
      })?.market;
    },
  },
  watch: {
    '$route.params.cryptoId'() {
      this.chartPoint = undefined;
      this.chartSeries = [];
      this.loadPriceChart('1D', false);
      refreshPrices();
      if (this.isRealXmr) refreshXmrWallet();
    },
  },
  mounted() {
    this.loadPriceChart(this.period, false);
  },
  methods: {
    goHome() {
      this.$router.replace({ name: 'home' });
    },
    async refresh() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        await withMinDelay(Promise.all([
          refreshPrices(),
          this.loadPriceChart(this.period, true),
          this.isRealXmr ? refreshXmrWallet() : Promise.resolve(),
        ]), 1400);
      } finally {
        this.isLoading = false;
      }
    },
    async loadPriceChart(period = this.period, force = false) {
      this.isLoadingChart = true;
      this.chartError = false;
      try {
        await CsPriceChart.loadApex();
        this.period = period;
        if (!this.$wallet) return;
        // Pequeña espera mínima para que se vea el indicador de carga como en la app real.
        const prices = await withMinDelay(getChartData(this.$wallet.crypto._id, period, force), 1100);
        this.chartSeries = prices;
      } catch (err) {
        console.error(err);
        this.chartError = true;
      } finally {
        this.isLoadingChart = false;
      }
    },
    setChartPoint(chartPoint) {
      if (chartPoint) {
        const timestamp = new Date(chartPoint[0]);
        const isCurrentYear = timestamp.getFullYear() === (new Date()).getFullYear();
        const format = this.period === '1Y' ? 'chart1Y' : (isCurrentYear ? 'shortCurrentYear' : 'short');
        this.chartPoint = {
          timestamp: this.$d(chartPoint[0], format),
          price: chartPoint[1],
        };
      } else {
        this.chartPoint = undefined;
      }
    },
    async remove() {
      this.showConfirmRemove = false;
      const cryptoId = this.$wallet?.crypto._id;
      if (!cryptoId) return;
      removeHolding(cryptoId);
      this.$router.replace({ name: 'home' });
    },
  },
};
</script>

<template>
  <SmartLayout
    wide
    :isLoading="isLoading"
    @refresh="refresh"
  >
    <template #navbar>
      <CsNavbar
        :title="$wallet?.crypto.name"
        :description="subtitleWithSymbol"
      >
        <template #left>
          <CsNavbarButton
            :title="$t('Back')"
            :aria-label="$t('Back')"
            @click="goHome"
          >
            <ArrowLeftIcon class="rtl-mirror" />
          </CsNavbarButton>
        </template>
        <template #right>
          <CsRefreshButton
            :isLoading="isLoading || $state.loadingPrices"
            @click="refresh"
          />
          <CryptoIndexDropdownMenu
            @remove="showConfirmRemove = true"
          />
        </template>
      </CsNavbar>
    </template>

    <div class="cs-crypto-detail__header-container">
      <div class="cs-crypto-detail__header">
        <CryptoIndexPrice
          :price="price"
          :change="change"
          :chartPoint="chartPoint"
        />
      </div>
      <CsPriceChart
        v-if="$wallet?.crypto.coingecko"
        :chartSeries="chartSeries"
        :period="period"
        :isLoading="isLoadingChart"
        :error="chartError"
        @changePeriod="(value) => loadPriceChart(value, false)"
        @crosshair="setChartPoint"
      />
    </div>
    <CryptoIndexBalance :price="price" />
    <CryptoIndexActions />

    <div
      v-if="$state.pricesError"
      class="cs-crypto-detail__notice"
    >
      {{ $t('Last price update failed. Pull to refresh or tap refresh.') }}
    </div>

    <CryptoIndexTools @remove="showConfirmRemove = true" />
    <CryptoIndexConfirmRemove
      :show="showConfirmRemove"
      @confirm="remove"
      @cancel="showConfirmRemove = false"
    />
  </SmartLayout>
</template>

<style lang="scss">
  .cs-crypto-detail {
    &__header-container {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-lg);
    }

    &__header {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--spacing-lg);
    }

    &__notice {
      @include text-sm;
      color: var(--color-secondary);
    }
  }
</style>
