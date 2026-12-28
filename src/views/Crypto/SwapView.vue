<script>
import Amount from '../../lib/Amount.js';
import {
  cryptoSubtitle,
  cryptoSubtitleWithSymbol,
  cryptoToFiat,
  formatCryptoAmount,
} from '../../lib/helpers.js';
import { randomDelay } from '../../lib/delay.js';
import {
  state,
  getCrypto,
  getPlatform,
  getHolding,
  getAddableCryptos,
  addHolding,
  ensurePrice,
  swapFunds,
  fetchFreshMoneroTx,
} from '../../lib/store.js';
import { estimateSwap, getProviderInfo, getSwapFee } from '../../lib/swap.js';

import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsCryptoList from '../../components/CsCryptoList.vue';
import CsCryptoLogo from '../../components/CsCryptoLogo.vue';
import CsFormAmountInput from '../../components/CsForm/CsFormAmountInput.vue';
import CsFormDropdown from '../../components/CsFormDropdown.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import CsFormTextareaReadonly from '../../components/CsForm/CsFormTextareaReadonly.vue';
import CsLoader from '../../components/CsLoader.vue';
import CsModal from '../../components/CsModal.vue';
import CsProviderList from '../../components/CsProviderList.vue';
import CsPoweredBy from '../../components/CsPoweredBy.vue';
import CsTransactionConfirm from '../../components/CsTransactionConfirm.vue';
import CsTransactionStatus from '../../components/CsTransactionStatus.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import BuyIcon from '../../assets/svg/buy.svg';
import EditIcon from '../../assets/svg/edit.svg';
import FilterIcon from '../../assets/svg/filter.svg';
import LocationIcon from '../../assets/svg/location.svg';
import PasteIcon from '../../assets/svg/paste.svg';
import ReceiveIcon from '../../assets/svg/receive.svg';
import SearchIcon from '../../assets/svg/search.svg';
import WalletSmallIcon from '../../assets/svg/walletSmall.svg';

const EXTRA_ID_CRYPTOS = ['xrp@ripple', 'stellar@stellar', 'stacks@stacks', 'iost@iost'];

export default {
  components: {
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsCryptoList,
    CsCryptoLogo,
    CsFormAmountInput,
    CsFormDropdown,
    CsFormGroup,
    CsFormInput,
    CsFormTextareaReadonly,
    CsLoader,
    CsModal,
    CsProviderList,
    CsPoweredBy,
    CsTransactionConfirm,
    CsTransactionStatus,
    BuyIcon,
    EditIcon,
    FilterIcon,
    LocationIcon,
    PasteIcon,
    ReceiveIcon,
    SearchIcon,
    WalletSmallIcon,
  },
  data() {
    return {
      step: 'index',
      stepsHistory: [],
      amountValue: undefined,
      target: undefined,
      query: '',
      filterPlatform: undefined,
      showAddModal: false,
      estimations: [],
      provider: 'changelly',
      errors: {},
      isLoading: false,
      isLoadingMax: false,
      isEstimating: false,
      estimateSeq: 0,
      estimateTimer: null,
      fee: '0',
      feeSymbol: '',
      amountTo: '',
      address: '',
      ownWallet: false,
      alias: '',
      extraId: '',
      confirmLoading: false,
      swapStatus: true,
      statusMessage: undefined,
      mectoLoading: false,
      mectoTimer: null,
      isPasteAvailable: typeof navigator.clipboard?.readText === 'function',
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
    priceFrom() {
      const price = state.prices[this.cryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    targetCryptoId() {
      return this.target?.crypto?._id;
    },
    priceToValue() {
      if (!this.targetCryptoId) return undefined;
      const price = state.prices[this.targetCryptoId]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    pricePlatformValue() {
      const id = this.platform?._id;
      if (!id) return undefined;
      const price = state.prices[id]?.price;
      return price !== undefined ? Number(price) : undefined;
    },
    providerInfo() {
      return this.provider ? getProviderInfo(this.provider) : {};
    },
    providerWritable() {
      return this.estimations.length > 1;
    },
    estimation() {
      if (!this.provider || !this.estimations.length) return undefined;
      return this.estimations.find((item) => item.provider === this.provider);
    },
    estimateFiat() {
      if (!this.estimation || !this.target || this.priceToValue === undefined) return undefined;
      try {
        const amount = Amount.fromString(this.estimation.result, this.target.crypto.decimals);
        return Number(cryptoToFiat(amount, this.priceToValue));
      } catch {
        return undefined;
      }
    },
    providerItems() {
      return this.estimations.map((item) => {
        const info = getProviderInfo(item.provider);
        return {
          ...info,
          description: `${item.result} ${this.target?.crypto.symbol || ''}`,
        };
      });
    },
    allTargetCryptos() {
      return state.catalog
        .filter((crypto) => {
          return crypto.supported
            && !crypto.deprecated
            && crypto.type !== 'custom'
            && crypto._id !== this.cryptoId;
        })
        .sort((a, b) => (a.meta?.rank || Infinity) - (b.meta?.rank || Infinity));
    },
    filteredTargetItems() {
      const query = this.query.trim().toLowerCase();
      const match = (crypto) => {
        if (this.filterPlatform && crypto.platform !== this.filterPlatform) return false;
        if (!query) return true;
        return crypto.name.toLowerCase().includes(query)
          || crypto.symbol.toLowerCase().includes(query)
          || crypto._id.toLowerCase().includes(query)
          || (crypto.address && crypto.address.toLowerCase() === query);
      };
      return this.allTargetCryptos.filter(match).map((crypto) => {
        const platform = getPlatform(crypto);
        return {
          crypto,
          platform,
          title: crypto.name,
          subtitle: cryptoSubtitleWithSymbol({ crypto, platform }),
        };
      });
    },
    targetCoins() {
      return this.filteredTargetItems.filter((item) => item.crypto.type === 'coin');
    },
    targetTokens() {
      return this.filteredTargetItems.filter((item) => item.crypto.type === 'token');
    },
    filterItems() {
      const reset = {
        crypto: { _id: 'reset', type: 'custom', name: 'All blockchains' },
        platform: undefined,
        title: this.$t('All blockchains'),
        subtitle: this.$t('Reset filter'),
      };
      const list = getAddableCryptos()
        .filter((item) => item.type === 'coin')
        .map((crypto) => {
          const platform = getPlatform(crypto);
          return {
            crypto,
            platform,
            title: crypto.name,
            subtitle: crypto.symbol,
          };
        });
      return [reset, ...list];
    },
    targetHeld() {
      return !!(this.target?.crypto && getHolding(this.target.crypto._id));
    },
    targetPlatformHeld() {
      return !!(this.target?.platform && getHolding(this.target.platform._id));
    },
    isExtraIdRequired() {
      return !!this.target?.crypto && EXTRA_ID_CRYPTOS.includes(this.target.crypto._id);
    },
    confirmTransaction() {
      return {
        exchange: true,
        crypto: this.crypto,
        platform: this.platform,
        amount: this.amountValue ? this.amountValue.toString() : '0',
        fee: this.fee,
        feeSymbol: this.feeSymbol,
        feeDecimals: this.platform?.decimals ?? this.crypto?.decimals ?? 12,
        price: this.priceFrom,
        pricePlatform: this.pricePlatformValue,
        priceTo: this.priceToValue,
        to: this.target,
        amountTo: this.amountTo,
        address: this.ownWallet ? 'your wallet' : this.address,
        alias: this.alias,
        extraId: this.extraId || undefined,
      };
    },
    layoutTitle() {
      if (this.step === 'target') return this.$t('Select target crypto');
      if (this.step === 'provider') return this.$t('Select provider');
      if (this.step === 'filterBlockchain') return this.$t('Choose a blockchain');
      if (this.step === 'confirm') return this.$t('Confirm swap');
      if (this.step === 'mecto') return this.$t('Mecto');
      return this.$t('Swap {symbol}', { symbol: this.crypto?.symbol || '' });
    },
    layoutDescription() {
      if (['index', 'address', 'meta', 'poor'].includes(this.step)) return this.subtitle;
      return '';
    },
    layoutWide() {
      return ['target', 'filterBlockchain'].includes(this.step);
    },
  },
  watch: {
    amountValue() {
      this.errors.amount = undefined;
      this.scheduleEstimate();
    },
  },
  mounted() {
    this.ensurePrices();
    if (!this.holding || Amount.fromString(this.holding.amount, this.crypto.decimals).value === 0n) {
      this.step = 'poor';
      this.stepsHistory = [];
    }
  },
  beforeUnmount() {
    if (this.estimateTimer) clearTimeout(this.estimateTimer);
    if (this.mectoTimer) clearTimeout(this.mectoTimer);
  },
  methods: {
    ensurePrices() {
      ensurePrice(this.cryptoId).catch(() => {});
      if (this.platform?._id && this.platform._id !== this.cryptoId) {
        ensurePrice(this.platform._id).catch(() => {});
      }
    },
    scrollTop() {
      this.$nextTick(() => {
        const el = document.querySelector('.main-layout__container');
        if (el) el.scrollTop = 0;
      });
    },
    go(step) {
      this.stepsHistory.push(this.step);
      this.step = step;
      this.onEnterStep(step);
      this.scrollTop();
    },
    back() {
      const prev = this.stepsHistory.pop();
      if (prev) {
        if (this.step === 'target' && prev !== 'filterBlockchain') {
          this.filterPlatform = undefined;
        }
        this.step = prev;
        this.onEnterStep(prev);
        this.scrollTop();
      } else {
        this.leave();
      }
    },
    leave() {
      if (window.history.state?.back) {
        this.$router.back();
      } else {
        this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
      }
    },
    onEnterStep(step) {
      if (step === 'target') {
        this.query = '';
        this.showAddModal = false;
      } else if (step === 'mecto') {
        this.startMecto();
      }
    },
    cleanEstimate() {
      this.estimations = [];
      this.provider = 'changelly';
    },
    resetEstimate() {
      this.estimateSeq += 1;
      if (this.estimateTimer) {
        clearTimeout(this.estimateTimer);
        this.estimateTimer = null;
      }
      this.cleanEstimate();
      this.errors = {};
      this.isEstimating = false;
    },
    scheduleEstimate() {
      if (this.estimateTimer) clearTimeout(this.estimateTimer);
      this.estimateTimer = setTimeout(() => {
        this.estimateTimer = null;
        this.runEstimate();
      }, 300);
    },
    feeDeductionAtom(feeStr) {
      if (this.crypto.type === 'token') return 0n;
      try {
        return Amount.fromString(String(feeStr), this.crypto.decimals).value;
      } catch {
        return 0n;
      }
    },
    async runEstimate() {
      const seq = ++this.estimateSeq;
      if (!this.target || !this.amountValue || this.amountValue.value <= 0n) {
        this.cleanEstimate();
        this.errors = {};
        this.isEstimating = false;
        return;
      }
      this.isEstimating = true;
      this.errors = {};
      try {
        const feeInfo = await getSwapFee({
          crypto: this.crypto,
          platform: this.platform,
          amount: this.amountValue.toString(),
          price: this.priceFrom,
        });
        const balanceAtom = this.holding ? Amount.fromString(this.holding.amount, this.crypto.decimals).value : 0n;
        const feeAtom = this.feeDeductionAtom(feeInfo.fee);
        if (this.amountValue.value + feeAtom > balanceAtom) {
          const err = new Error('Value is too big');
          err.name = 'BigAmountError';
          const maxAtom = balanceAtom - feeAtom;
          err.amount = new Amount(maxAtom > 0n ? maxAtom : 0n, this.crypto.decimals).toString();
          throw err;
        }
        const list = await estimateSwap({
          fromCryptoId: this.cryptoId,
          toCryptoId: this.target.crypto._id,
          amount: this.amountValue.toString(),
          fromDecimals: this.crypto.decimals,
          toDecimals: this.target.crypto.decimals,
        });
        if (seq !== this.estimateSeq) return;
        this.estimations = list;
        this.provider = list[0].provider;
        this.errors = {};
      } catch (err) {
        if (seq !== this.estimateSeq) return;
        this.cleanEstimate();
        this.errors = {};
        this.handleSwapError(err);
      } finally {
        if (seq === this.estimateSeq) this.isEstimating = false;
      }
    },
    handleSwapError(err) {
      const symbol = this.crypto?.symbol || '';
      const decimals = this.crypto?.decimals ?? 12;
      switch (err?.name) {
        case 'BigAmountError':
        case 'SwapBigAmountError': {
          const amount = formatCryptoAmount(String(err.amount ?? ''), decimals);
          this.errors.amount = this.$t('Value is too big, maximum {amount} {symbol} (incl. fee)', { amount, symbol });
          break;
        }
        case 'SwapSmallAmountError': {
          const amount = formatCryptoAmount(String(err.amount ?? ''), decimals);
          this.errors.amount = this.$t('Value is too small, minimum {amount} {symbol}', { amount, symbol });
          break;
        }
        case 'SwapInvalidAmountError':
          this.errors.amount = this.$t('Invalid value');
          break;
        case 'SwapUnavailableError':
        case 'SwapRequestError':
        default:
          this.provider = null;
          this.errors.provider = this.$t('There are currently no providers available');
          if (err?.name !== 'SwapUnavailableError') {
            console.warn('No se pudo estimar el swap:', err);
          }
          break;
      }
    },
    async setMaxAmount() {
      if (this.isLoadingMax || !this.holding || !this.crypto) return;
      this.isLoadingMax = true;
      try {
        const feeInfo = await getSwapFee({
          crypto: this.crypto,
          platform: this.platform,
          amount: this.amountValue?.toString(),
          price: this.priceFrom,
        });
        const balanceAtom = Amount.fromString(this.holding.amount, this.crypto.decimals).value;
        const feeAtom = this.feeDeductionAtom(feeInfo.fee);
        const maxAtom = balanceAtom - feeAtom;
        this.amountValue = new Amount(maxAtom > 0n ? maxAtom : 0n, this.crypto.decimals);
        this.errors.amount = undefined;
      } catch (err) {
        console.warn('No se pudo calcular el máximo:', err);
      } finally {
        this.isLoadingMax = false;
      }
    },
    async confirmIndex() {
      if (this.isLoading) return;
      if (!this.amountValue || this.amountValue.value <= 0n) {
        this.errors.amount = this.$t('Invalid value');
        return;
      }
      if (!this.target) {
        this.errors.to = this.$t('Please select a crypto to swap');
        return;
      }
      if (this.errors.amount || this.errors.to || this.errors.provider || !this.estimation) return;
      this.isLoading = true;
      try {
        const feeInfo = await getSwapFee({
          crypto: this.crypto,
          platform: this.platform,
          amount: this.amountValue.toString(),
          price: this.priceFrom,
        });
        this.fee = feeInfo.fee;
        this.feeSymbol = feeInfo.symbol;
        this.amountTo = this.estimation.result;
        this.alias = '';
        this.extraId = '';
        if (this.targetHeld) {
          this.ownWallet = true;
          this.address = 'your wallet';
        } else {
          this.ownWallet = false;
          this.address = '';
        }
        this.errors = {};
        this.go('address');
      } catch (err) {
        this.handleSwapError(err);
      } finally {
        this.isLoading = false;
      }
    },
    selectTarget(cryptoId) {
      const crypto = getCrypto(cryptoId);
      if (!crypto) return;
      const platform = getPlatform(crypto);
      this.target = { crypto, platform };
      this.resetEstimate();
      ensurePrice(crypto._id).catch(() => {});
      if (!crypto.supported || getHolding(crypto._id)) {
        this.back();
        this.scheduleEstimate();
        return;
      }
      this.showAddModal = true;
    },
    addTarget() {
      this.showAddModal = false;
      const target = this.target;
      if (!target) return;
      if (!getHolding(target.crypto._id)) {
        addHolding(target.crypto._id, '0');
      }
      if (target.crypto.type === 'token' && target.platform && !getHolding(target.platform._id)) {
        addHolding(target.platform._id, '0');
      }
      this.errors = {};
      this.back();
      this.scheduleEstimate();
    },
    skipAddTarget() {
      this.showAddModal = false;
      this.errors = {};
      this.back();
      this.scheduleEstimate();
    },
    selectProviderItem(item) {
      this.provider = item.id;
      this.back();
    },
    selectFilter(cryptoId) {
      this.filterPlatform = cryptoId === 'reset' ? undefined : cryptoId;
      this.back();
    },
    switchWallet() {
      if (this.ownWallet) {
        this.ownWallet = false;
        this.address = '';
      } else {
        this.ownWallet = true;
        this.address = 'your wallet';
      }
      this.errors.address = undefined;
    },
    pasteAddress() {
      navigator.clipboard.readText().then((text) => {
        this.address = String(text || '').trim();
        this.errors.address = undefined;
      }, () => {});
    },
    confirmAddress() {
      this.errors.address = undefined;
      if (this.ownWallet) {
        this.address = 'your wallet';
      } else {
        const address = String(this.address || '').trim();
        if (!address) {
          this.errors.address = this.$t('Address should not be empty');
          return;
        }
        if (address.length < 8) {
          this.errors.address = this.$t('Invalid address');
          return;
        }
        this.address = address;
      }
      if (this.isExtraIdRequired && !this.extraId) {
        this.go('meta');
        return;
      }
      this.go('confirm');
    },
    confirmMeta() {
      this.extraId = String(this.extraId || '').trim();
      this.go('confirm');
    },
    startMecto() {
      if (this.mectoTimer) clearTimeout(this.mectoTimer);
      this.mectoLoading = true;
      this.mectoTimer = setTimeout(() => {
        this.mectoLoading = false;
        this.mectoTimer = null;
      }, 1300);
    },
    async executeSwap() {
      if (this.confirmLoading) return;
      this.confirmLoading = true;
      try {
        const fromIsXmr = this.cryptoId === 'monero@monero';
        const toIsXmr = this.target?.crypto?._id === 'monero@monero';
        const fetchSource = fromIsXmr ? fetchFreshMoneroTx().catch(() => null) : Promise.resolve(null);
        const fetchTarget = toIsXmr ? fetchFreshMoneroTx().catch(() => null) : Promise.resolve(null);
        const [, realTx, realTxTo] = await Promise.all([
          randomDelay(3200, 4400),
          fetchSource,
          fetchTarget,
        ]);
        swapFunds(this.cryptoId, this.target.crypto._id, this.amountValue.toString(), this.amountTo, {
          fee: this.fee,
          realTx,
          realTxTo,
          provider: {
            id: this.providerInfo?.id || this.provider || '',
            name: this.providerInfo?.name || '',
            url: this.providerInfo?.url || '',
          },
        });
        this.swapStatus = true;
        this.statusMessage = undefined;
        this.go('status');
      } catch (err) {
        console.error('Error ejecutando el swap:', err);
        this.swapStatus = false;
        this.statusMessage = undefined;
        this.go('status');
      } finally {
        this.confirmLoading = false;
      }
    },
    statusDone() {
      if (this.swapStatus) {
        this.finish();
      } else {
        const prev = this.stepsHistory.pop();
        this.step = prev || 'confirm';
        this.scrollTop();
      }
    },
    finish() {
      this.$router.replace({ name: 'crypto', params: { cryptoId: this.cryptoId } });
    },
    goReceive() {
      this.$router.push({ name: 'crypto.receive', params: { cryptoId: this.cryptoId } });
    },
  },
};
</script>

<template>
  <CsTransactionStatus
    v-if="step === 'status'"
    :title="$t('Confirm swap')"
    :status="swapStatus"
    :message="statusMessage"
    :onDone="statusDone"
  />
  <MainLayout
    v-else
    :title="layoutTitle"
    :description="layoutDescription"
    :wide="layoutWide"
    :onBack="back"
  >
    <!-- Paso 1: importe, destino y proveedor -->
    <template v-if="step === 'index'">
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
        <CsButton
          type="secondary"
          :isLoading="isLoadingMax"
          @click="setMaxAmount"
        >
          {{ $t('max') }}
        </CsButton>
      </CsFormGroup>

      <CsFormGroup class="crypto-exchange-step-index__growing-group">
        <CsFormDropdown
          :label="$t('To')"
          :error="errors.to"
          :value="target?.crypto.name || ''"
          @click="go('target')"
        >
          <template #before>
            <CsCryptoLogo
              v-if="target"
              :crypto="target.crypto"
              :platform="target.platform"
            />
          </template>
        </CsFormDropdown>
        <CsFormDropdown
          :label="$t('Provider')"
          :error="errors.provider"
          :value="providerInfo.name || ''"
          :writable="providerWritable"
          @click="providerWritable && go('provider')"
        >
          <template #before>
            <img
              v-if="providerInfo.logo?.[$resolvedTheme]"
              :src="providerInfo.logo[$resolvedTheme]"
              :alt="providerInfo.name"
              class="crypto-exchange-step-index__provider-logo"
              loading="lazy"
            >
          </template>
        </CsFormDropdown>
        <div
          v-if="target && estimation"
          class="crypto-exchange-step-index__info"
        >
          <div>
            <span dir="ltr">{{ estimation.result }} {{ target.crypto.symbol }}</span>
          </div>
          <div v-if="estimateFiat !== undefined">
            <span dir="ltr">{{ $fiatPrecise(estimateFiat) }}</span>
          </div>
        </div>
      </CsFormGroup>

      <CsButtonGroup>
        <CsButton
          type="primary"
          :isLoading="isLoading || isEstimating"
          @click="confirmIndex"
        >
          {{ $t('Continue') }}
        </CsButton>
      </CsButtonGroup>
    </template>

    <!-- Sin fondos -->
    <template v-else-if="step === 'poor'">
      <div class="cs-poor__content">
        {{ $t('No funds. Buy or receive {symbol} to continue.', { symbol: crypto.symbol }) }}
      </div>
      <CsButtonGroup
        class="cs-poor__actions"
        type="circle"
      >
        <CsButton
          type="circle"
          @click="goReceive"
        >
          <template #circle>
            <BuyIcon />
          </template>
          {{ $t('Buy') }}
        </CsButton>
        <CsButton
          type="circle"
          @click="goReceive"
        >
          <template #circle>
            <ReceiveIcon />
          </template>
          {{ $t('Receive') }}
        </CsButton>
      </CsButtonGroup>
    </template>

    <!-- Selección de crypto destino -->
    <template v-else-if="step === 'target'">
      <div class="crypto-exchange-step-target__actions">
        <div class="crypto-exchange-step-target__action-search">
          <CsFormInput
            v-model="query"
            class="crypto-exchange-step-target__action-input"
            :placeholder="$t('Search')"
            small
            clear
          >
            <template #before>
              <SearchIcon />
            </template>
            <template #button>
              <CsButton
                small
                :type="filterPlatform ? 'primary-light' : 'secondary'"
                @click="go('filterBlockchain')"
              >
                <FilterIcon />
              </CsButton>
            </template>
          </CsFormInput>
        </div>
      </div>
      <div
        v-if="!targetCoins.length && !targetTokens.length"
        class="crypto-exchange-step-target__message"
      >
        {{ $t('No coins or tokens found.') }}
      </div>
      <CsCryptoList
        class="crypto-exchange-step-target__list"
        :header="$t('Coins')"
        :items="targetCoins"
        :selected="target?.crypto._id || ''"
        :columns="true"
        @select="selectTarget"
      />
      <CsCryptoList
        class="crypto-exchange-step-target__list crypto-exchange-step-target__list--last"
        :header="$t('Tokens')"
        :items="targetTokens"
        :selected="target?.crypto._id || ''"
        :columns="true"
        @select="selectTarget"
      />
      <CsModal
        :show="showAddModal"
        :title="target?.crypto.type === 'coin' ? $t('Add coin') : $t('Add token')"
        @close="skipAddTarget"
      >
        <template v-if="target">
          <div>
            {{ $t('Do you want to add {crypto} to your wallet?', { crypto: target.crypto.name }) }}
          </div>
          <div v-if="target.crypto.type === 'token' && !targetPlatformHeld">
            {{ $t("{crypto} is based on {platform}, which isn't in your wallet yet, so it will also be added.", { platform: target.platform.name, crypto: target.crypto.name }) }}
          </div>
        </template>
        <template #footer>
          <CsButtonGroup>
            <CsButton
              type="primary"
              @click="addTarget"
            >
              {{ $t('Add') }}
            </CsButton>
            <CsButton
              type="primary-link"
              @click="skipAddTarget"
            >
              {{ $t('Cancel') }}
            </CsButton>
          </CsButtonGroup>
        </template>
      </CsModal>
    </template>

    <!-- Filtro por blockchain -->
    <template v-else-if="step === 'filterBlockchain'">
      <CsCryptoList
        class="crypto-exchange-step-filter-blockchain__list"
        :header="$t('Blockchains')"
        :items="filterItems"
        :selected="filterPlatform || ''"
        :columns="true"
        @select="selectFilter"
      />
    </template>

    <!-- Selección de proveedor -->
    <template v-else-if="step === 'provider'">
      <CsProviderList
        :items="providerItems"
        type="select"
        @click="selectProviderItem"
      />
    </template>

    <!-- Dirección de destino -->
    <template v-else-if="step === 'address'">
      <CsFormGroup class="crypto-exchange-step-address__container">
        <CsFormTextareaReadonly
          :label="$t('Destination blockchain')"
          :value="target?.platform.name || ''"
          :inheritDir="false"
        >
          <template #before>
            <CsCryptoLogo
              v-if="target"
              :crypto="target.platform"
            />
          </template>
        </CsFormTextareaReadonly>

        <CsFormTextareaReadonly
          v-if="ownWallet"
          :label="$t('Wallet address')"
          :value="$t('Your wallet')"
          :inheritDir="false"
        >
          <template #before>
            <WalletSmallIcon />
          </template>
          <template #after>
            <EditIcon
              class="crypto-exchange-step-address__switch"
              @click="switchWallet"
            />
          </template>
        </CsFormTextareaReadonly>

        <template v-else>
          <CsFormInput
            v-model="address"
            :label="$t('Wallet address')"
            :error="errors.address"
            clear
            @update:modelValue="errors.address = undefined"
          />
          <CsButtonGroup
            class="crypto-exchange-step-address__actions"
            type="circle"
          >
            <CsButton
              v-if="targetHeld"
              type="circle"
              @click="switchWallet"
            >
              <template #circle>
                <WalletSmallIcon />
              </template>
              {{ $t('Your wallet') }}
            </CsButton>
            <CsButton
              v-if="isPasteAvailable"
              type="circle"
              @click="pasteAddress"
            >
              <template #circle>
                <PasteIcon />
              </template>
              {{ $t('Paste') }}
            </CsButton>
            <CsButton
              v-if="target?.crypto.supported"
              type="circle"
              @click="go('mecto')"
            >
              <template #circle>
                <LocationIcon />
              </template>
              {{ $t('Mecto') }}
            </CsButton>
          </CsButtonGroup>
        </template>
      </CsFormGroup>

      <CsButtonGroup>
        <CsButton
          type="primary"
          @click="confirmAddress"
        >
          {{ $t('Continue') }}
        </CsButton>
        <CsPoweredBy
          v-if="providerInfo.name"
          :powered="providerInfo"
        />
      </CsButtonGroup>
    </template>

    <!-- Extra ID (XRP, XLM, etc.) -->
    <template v-else-if="step === 'meta'">
      <CsFormGroup class="crypto-exchange-step-meta__container">
        <CsFormInput
          v-model="extraId"
          :label="$t('Extra ID')"
          :placeholder="$t('(optional)')"
          :error="errors.extraId"
          @update:modelValue="errors.extraId = undefined"
        />
      </CsFormGroup>
      <CsButton
        type="primary"
        @click="confirmMeta"
      >
        {{ $t('Continue') }}
      </CsButton>
    </template>

    <!-- Mecto -->
    <template v-else-if="step === 'mecto'">
      <CsLoader v-if="mectoLoading" />
      <div
        v-else
        class="cs-mecto__results"
      >
        {{ $t('No users found nearby.') }}
      </div>
      <CsButton
        v-if="!mectoLoading"
        type="primary"
        @click="startMecto"
      >
        {{ $t('Search again') }}
      </CsButton>
    </template>

    <!-- Confirmar swap -->
    <template v-else-if="step === 'confirm'">
      <CsTransactionConfirm
        :transaction="confirmTransaction"
        :powered="providerInfo"
        :isLoading="confirmLoading"
        @confirm="executeSwap"
      />
    </template>
  </MainLayout>
</template>

<style lang="scss">
  .crypto-exchange-step-index {
    &__growing-group {
      flex-grow: 1;
    }

    &__provider-logo {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    &__info {
      @include text-md;
      display: flex;
      flex-direction: column;
      gap: var(--spacing-2xs);
    }
  }

  .crypto-exchange-step-target {
    &__actions {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
    }

    &__action-search {
      flex-basis: 100%;
      min-width: 0;
    }

    &__message {
      @include text-md;
    }

    &__list--last {
      margin-top: calc(-1 * var(--spacing-lg));
    }
  }

  .crypto-exchange-step-address {
    &__container {
      flex-grow: 1;
    }

    &__switch {
      cursor: pointer;
    }

    &__actions {
      width: 100%;
      max-width: 25rem;
      align-self: center;
    }
  }

  .crypto-exchange-step-meta__container,
  .cs-poor__content,
  .cs-mecto__results {
    @include text-md;
    flex-grow: 1;
  }

  .cs-poor__actions {
    width: 100%;
    max-width: 25rem;
    align-self: center;
  }
</style>
