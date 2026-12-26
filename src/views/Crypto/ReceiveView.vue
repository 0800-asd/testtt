<script>
import QRCode from 'qrcode-svg';
import { cryptoSubtitle, copyText, safeOpen } from '../../lib/helpers.js';
import { state, getCrypto, getPlatform } from '../../lib/store.js';
import { getAddressTypes, getReceiveAddress } from '../../lib/address.js';
import { xmr, initXmrWallet } from '../../lib/xmr-wallet.js';

import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormTextareaReadonly from '../../components/CsForm/CsFormTextareaReadonly.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import ChevronLeftIcon from '../../assets/svg/chevronLeft.svg';
import ChevronRightIcon from '../../assets/svg/chevronRight.svg';
import CoinsIcon from '../../assets/svg/coins.svg';
import CopyIcon from '../../assets/svg/copy.svg';
import LocationFillIcon from '../../assets/svg/locationFill.svg';
import LocationIcon from '../../assets/svg/location.svg';
import ShareIcon from '../../assets/svg/share.svg';

export default {
  components: {
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsFormTextareaReadonly,
    ChevronLeftIcon,
    ChevronRightIcon,
    CoinsIcon,
    CopyIcon,
    LocationFillIcon,
    LocationIcon,
    ShareIcon,
  },
  data() {
    return {
      addressTypeIndex: 0,
      isCopied: false,
      isMectoEnabled: false,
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
    addressTypes() {
      return getAddressTypes(this.cryptoId);
    },
    isAddressTypesSupported() {
      return this.addressTypes.length > 1;
    },
    isRealXmr() {
      return state.realXmr && this.cryptoId === 'monero@monero';
    },
    addressType() {
      return this.addressTypes[this.addressTypeIndex] || this.addressTypes[0];
    },
    address() {
      if (this.isRealXmr) {
        return this.addressType.value === 'subaddress' ? xmr.subaddress : xmr.address;
      }
      return getReceiveAddress(this.cryptoId, this.addressType.value);
    },
    addressLabel() {
      const base = this.$t('Your wallet address');
      if (!this.isAddressTypesSupported) return base;
      return `${base} (${this.$t(this.addressType.label)})`;
    },
    qr() {
      const qrcode = new QRCode({
        content: this.address,
        join: true,
        padding: 0,
        container: 'svg-viewbox',
      });
      return qrcode.svg();
    },
  },
  mounted() {
    if (this.isRealXmr) {
      initXmrWallet().catch(() => {});
    }
  },
  methods: {
    prevAddressType() {
      if (this.addressTypeIndex === 0) return;
      this.addressTypeIndex -= 1;
    },
    nextAddressType() {
      if (this.addressTypeIndex === this.addressTypes.length - 1) return;
      this.addressTypeIndex += 1;
    },
    async copy() {
      const ok = await copyText(this.address);
      if (!ok) return;
      this.isCopied = true;
      setTimeout(() => {
        this.isCopied = false;
      }, 1000);
    },
    toggleMecto() {
      this.isMectoEnabled = !this.isMectoEnabled;
    },
    async share() {
      try {
        if (navigator.share) {
          await navigator.share({
            title: this.$t('Wallet address'),
            text: this.address,
          });
        } else {
          const body = encodeURIComponent(`${this.address}\n\nSent from Coin Wallet\nhttps://coin.space`);
          safeOpen(`mailto:?body=${body}`);
        }
      } catch {}
    },
  },
};
</script>

<!-- eslint-disable vue/no-v-html -->
<template>
  <MainLayout
    :title="$t('Receive {symbol}', { symbol: crypto?.symbol || '' })"
    :description="subtitle"
  >
    <div class="cs-receive__qr-wrapper">
      <CsButton
        v-if="isAddressTypesSupported"
        class="cs-receive__address-type-button"
        :class="{ 'cs-receive__address-type-button--disabled': addressTypeIndex === 0 }"
        @click="prevAddressType"
      >
        <ChevronLeftIcon class="rtl-mirror" />
      </CsButton>
      <div
        class="cs-receive__qr"
        v-html="qr"
      />
      <CsButton
        v-if="isAddressTypesSupported"
        class="cs-receive__address-type-button"
        :class="{ 'cs-receive__address-type-button--disabled': addressTypeIndex === addressTypes.length - 1 }"
        @click="nextAddressType"
      >
        <ChevronRightIcon class="rtl-mirror" />
      </CsButton>
    </div>

    <div class="cs-receive__input-wrapper">
      <CsFormTextareaReadonly
        :value="address"
        :label="addressLabel"
        :info="isAddressTypesSupported ? $t('Your wallet address') : false"
      >
        <template #info>
          <div v-if="isAddressTypesSupported">
            {{ $t('Not all address types are fully compatible on all platforms, so it is important to use a compatible address.') }}
          </div>
        </template>
      </CsFormTextareaReadonly>
    </div>

    <CsButtonGroup
      class="cs-receive__actions"
      type="circle"
    >
      <CsButton
        type="circle"
        @click="copy"
      >
        <template #circle>
          <CopyIcon />
        </template>
        {{ isCopied ? $t('Copied!') : $t('Copy') }}
      </CsButton>
      <CsButton
        type="circle"
        :class="{ 'cs-receive__mecto': isMectoEnabled }"
        @click="toggleMecto"
      >
        <template #circle>
          <LocationFillIcon v-if="isMectoEnabled" />
          <LocationIcon v-else />
        </template>
        {{ (isMectoEnabled ? $t('Disable') : $t('Enable')) + ' Mecto' }}
      </CsButton>
      <CsButton
        type="circle"
        @click="share"
      >
        <template #circle>
          <ShareIcon />
        </template>
        {{ $t('Share') }}
      </CsButton>
      <CsButton
        v-if="cryptoId === 'monero@monero'"
        type="circle"
        @click="$router.push({ name: 'crypto.receive.accept', params: { cryptoId } })"
      >
        <template #circle>
          <CoinsIcon />
        </template>
        {{ $t('Accept') }}
      </CsButton>
    </CsButtonGroup>
  </MainLayout>
</template>

<style lang="scss">
  .cs-receive {
    &__qr-wrapper {
      display: flex;
      align-items: center;
      justify-content: center;
    }

    &__qr {
      width: 12rem;
      height: 12rem;
      flex-shrink: 0;
      padding: var(--spacing-md);
      border: 1px solid var(--color-neutral);
      border-radius: 0.625rem;
      background-color: var(--color-white);
    }

    &__qr svg {
      display: block;
      width: 100%;
      height: 100%;
    }

    &__address-type-button {
      width: 3.5rem;
      height: 3.5rem;

      &--disabled {
        opacity: 0.4;
        pointer-events: none;
      }

      svg {
        width: var(--spacing-xl);
        height: var(--spacing-xl);
        margin: 0 auto;
      }
    }

    &__input-wrapper {
      flex-grow: 1;
    }

    &__actions {
      position: relative;
      width: 100%;
      max-width: 25rem;
      align-self: center;
    }

    &__mecto {
      .cs-button__circle {
        background-color: var(--color-primary-brand);

        @include hover {
          background-color: var(--color-primary-brand-d-5);
        }

        &:active {
          background-color: var(--color-primary-brand-d-10);
        }
      }
    }
  }
</style>
