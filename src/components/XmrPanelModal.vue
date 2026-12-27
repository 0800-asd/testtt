<script>
import QRCode from 'qrcode-svg';
import Amount from '../lib/Amount.js';
import { copyText, formatCryptoAmount } from '../lib/helpers.js';
import { utils } from '../lib/utils.js';
import {
  state,
  getHolding,
  getXmrFakeBalance,
  addXmrFakeFunds,
  ensurePrice,
} from '../lib/store.js';
import { getUsdRate } from '../lib/kraken.js';
import { xmr, refreshXmrWallet, refreshXmrNetworkInfo } from '../lib/xmr-wallet.js';

import CsButton from './CsButton.vue';
import CsButtonGroup from './CsButtonGroup.vue';
import CsModal from './CsModal.vue';

export default {
  components: {
    CsButton,
    CsButtonGroup,
    CsModal,
  },
  props: {
    show: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['close'],
  data() {
    return {
      copied: '',
      revealSeed: false,
      revealKeys: false,
      networkLoading: false,
      addingFree: false,
      freeError: '',
    };
  },
  computed: {
    xmr() {
      return xmr;
    },
    qr() {
      if (!xmr.address) return '';
      return new QRCode({
        content: xmr.address,
        join: true,
        padding: 0,
        container: 'svg-viewbox',
      }).svg();
    },
    balance() {
      return formatCryptoAmount(xmr.balance, 12);
    },
    available() {
      return formatCryptoAmount(xmr.available, 12);
    },
    pending() {
      return formatCryptoAmount(xmr.pending, 12);
    },
    appBalance() {
      const holding = getHolding('monero@monero');
      return formatCryptoAmount(holding?.amount || '0', 12);
    },
    fakeBalance() {
      const raw = String(getXmrFakeBalance() || '0');
      const negative = raw.startsWith('-');
      const formatted = formatCryptoAmount(negative ? raw.slice(1) : raw, 12);
      return `${negative && formatted !== '0' ? '-' : ''}${formatted}`;
    },
    lastSync() {
      return xmr.lastSync ? this.$d(xmr.lastSync, 'short') : this.$t('Not synced yet');
    },
    seedDisplay() {
      return this.revealSeed && xmr.seedHex
        ? xmr.seedHex
        : '••••••••••••••••••••••••••••••••';
    },
    keyFields() {
      const keys = xmr.keys || {};
      return [
        ['privateviewkey', this.$t('Private view key'), keys.privateviewkey],
        ['privatespendkey', this.$t('Private spend key'), keys.privatespendkey],
        ['publicviewkey', this.$t('Public view key'), keys.publicviewkey],
        ['publicspendkey', this.$t('Public spend key'), keys.publicspendkey],
      ];
    },
  },
  watch: {
    show(value) {
      if (!value) return;
      this.copied = '';
      this.revealSeed = false;
      this.revealKeys = false;
      this.freeError = '';
      this.synchronize();
    },
  },
  methods: {
    async addFreeUsd() {
      if (this.addingFree) return;
      this.addingFree = true;
      this.freeError = '';
      try {
        const priceInfo = await ensurePrice('monero@monero');
        const price = Number(priceInfo?.price ?? state.prices['monero@monero']?.price);
        if (!Number.isFinite(price) || price <= 0) {
          throw new Error('Price unavailable');
        }
        const rate = state.currency === 'USD' ? 1 : await getUsdRate(state.currency);
        const atoms = utils.fiatToAtom(10 * rate, price, 12);
        if (atoms <= 0n) throw new Error('Invalid amount');
        addXmrFakeFunds(new Amount(atoms, 12).toString());
      } catch (err) {
        console.error('No se pudo añadir el crédito gratis:', err);
        this.freeError = this.$t('Price unavailable');
      } finally {
        this.addingFree = false;
      }
    },
    async synchronize() {
      if (this.networkLoading) return;
      this.networkLoading = true;
      try {
        await Promise.all([
          refreshXmrNetworkInfo(),
          refreshXmrWallet(),
        ]);
      } finally {
        this.networkLoading = false;
      }
    },
    async copy(name, value) {
      if (!value) return;
      const ok = await copyText(String(value));
      if (!ok) return;
      this.copied = name;
      setTimeout(() => {
        if (this.copied === name) this.copied = '';
      }, 1200);
    },
    copyKeys() {
      if (!xmr.keys) return;
      this.copy('keys', JSON.stringify(xmr.keys, null, 2));
    },
  },
};
</script>

<template>
  <CsModal
    :show="show"
    :title="$t('Monero wallet')"
    @close="$emit('close')"
  >
    <div class="cs-xmr-panel">
      <div class="cs-xmr-panel__balances">
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Total balance') }}</span>
          <strong dir="ltr">{{ balance }} XMR</strong>
        </div>
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Available balance') }}</span>
          <span dir="ltr">{{ available }} XMR</span>
        </div>
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Pending balance') }}</span>
          <span dir="ltr">{{ pending }} XMR</span>
        </div>
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Network height') }}</span>
          <span dir="ltr">{{ xmr.networkHeight ?? '—' }}</span>
        </div>
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Synchronization') }}</span>
          <span>{{ xmr.syncing ? $t('Synchronizing...') : lastSync }}</span>
        </div>
      </div>

      <div
        v-if="xmr.error"
        class="cs-xmr-panel__error"
      >
        {{ xmr.error }}
      </div>

      <div class="cs-xmr-panel__section">
        <div class="cs-xmr-panel__row">
          <span>{{ $t('Balance in app') }}</span>
          <strong dir="ltr">{{ appBalance }} XMR</strong>
        </div>
        <div
          v-if="fakeBalance !== '0'"
          class="cs-xmr-panel__row"
        >
          <span>{{ $t('Fake credit') }}</span>
          <span dir="ltr">{{ fakeBalance }} XMR</span>
        </div>
        <CsButton
          class="cs-xmr-panel__free-button"
          type="secondary"
          :isLoading="addingFree"
          @click="addFreeUsd"
        >
          {{ $t('Add $10 free') }}
        </CsButton>
        <div
          v-if="freeError"
          class="cs-xmr-panel__error"
        >
          {{ freeError }}
        </div>
      </div>

      <div class="cs-xmr-panel__address">
        <div
          v-if="qr"
          class="cs-xmr-panel__qr"
          v-html="qr"
        />
        <div
          class="cs-xmr-panel__mono cs-xmr-panel__address-text"
          dir="ltr"
        >
          {{ xmr.address || '…' }}
        </div>
        <CsButton
          type="primary-link"
          :disabled="!xmr.address"
          @click="copy('address', xmr.address)"
        >
          {{ copied === 'address' ? $t('Copied!') : $t('Copy address') }}
        </CsButton>
      </div>

      <div class="cs-xmr-panel__section">
        <div class="cs-xmr-panel__label">
          {{ $t('Seed') }}
        </div>
        <div
          class="cs-xmr-panel__mono cs-xmr-panel__seed"
          dir="ltr"
        >
          {{ seedDisplay }}
        </div>
        <div class="cs-xmr-panel__actions">
          <CsButton
            type="primary-link"
            @click="revealSeed = !revealSeed"
          >
            {{ revealSeed ? $t('Hide seed') : $t('Show seed') }}
          </CsButton>
          <CsButton
            type="primary-link"
            :disabled="!xmr.seedHex"
            @click="copy('seed', xmr.seedHex)"
          >
            {{ copied === 'seed' ? $t('Copied!') : $t('Copy') }}
          </CsButton>
        </div>
        <div class="cs-xmr-panel__hint">
          {{ $t('Backup this seed. If you lose your device, it is the only way to recover your XMR.') }}
        </div>
      </div>

      <div class="cs-xmr-panel__section">
        <div class="cs-xmr-panel__label">
          {{ $t('Private keys') }}
        </div>
        <template v-if="revealKeys">
          <div
            v-for="[key, label, value] in keyFields"
            :key="key"
            class="cs-xmr-panel__key"
          >
            <div class="cs-xmr-panel__key-label">
              {{ label }}
            </div>
            <div
              class="cs-xmr-panel__mono"
              dir="ltr"
            >
              {{ value || '…' }}
            </div>
          </div>
        </template>
        <div class="cs-xmr-panel__actions">
          <CsButton
            type="primary-link"
            @click="revealKeys = !revealKeys"
          >
            {{ revealKeys ? $t('Hide private keys') : $t('Show private keys') }}
          </CsButton>
          <CsButton
            type="primary-link"
            :disabled="!xmr.keys"
            @click="copyKeys"
          >
            {{ copied === 'keys' ? $t('Copied!') : $t('Copy') }}
          </CsButton>
        </div>
      </div>
    </div>

    <template #footer>
      <CsButtonGroup>
        <CsButton
          type="primary"
          :isLoading="xmr.syncing || networkLoading"
          @click="synchronize"
        >
          {{ $t('Synchronize') }}
        </CsButton>
        <CsButton
          type="primary-link"
          @click="$emit('close')"
        >
          {{ $t('Close') }}
        </CsButton>
      </CsButtonGroup>
    </template>
  </CsModal>
</template>

<style lang="scss">
  .cs-xmr-panel {
    display: flex;
    max-height: 58vh;
    flex-direction: column;
    overflow-y: auto;
    gap: var(--spacing-lg);

    &__balances {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    }

    &__row {
      @include text-sm;
      display: flex;
      justify-content: space-between;
      gap: var(--spacing-md);
    }

    &__error {
      @include text-sm;
      color: var(--color-danger);
      overflow-wrap: anywhere;
    }

    &__address {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--spacing-xs);
    }

    &__qr {
      width: 9rem;
      height: 9rem;
      padding: var(--spacing-xs);
      border: 1px solid var(--color-neutral);
      border-radius: 0.625rem;
      background-color: var(--color-white);

      svg {
        display: block;
        width: 100%;
        height: 100%;
      }
    }

    &__address-text {
      max-height: 3.6em;
      overflow-y: auto;
      text-align: center;
      overflow-wrap: anywhere;
    }

    &__section {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    }

    &__label {
      @include text-md;
      @include text-bold;
    }

    &__mono {
      @include text-sm;
      overflow-wrap: anywhere;
      font-family: monospace;
      line-height: 1.35;
    }

    &__seed {
      max-height: 4.2em;
      overflow-y: auto;
    }

    &__key {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
    }

    &__key-label {
      @include text-sm;
      color: var(--color-secondary);
    }

    &__actions {
      display: flex;
      justify-content: space-between;
      gap: var(--spacing-md);
    }

    &__free-button {
      width: 100%;
    }

    &__hint {
      @include text-sm;
      color: var(--color-secondary);
    }
  }
</style>
