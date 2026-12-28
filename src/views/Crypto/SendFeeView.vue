<script>
import { cryptoSubtitle } from '../../lib/helpers.js';
import { getCrypto, getPlatform } from '../../lib/store.js';
import { getBlocktime } from '../../lib/chain.js';

import CsButton from '../../components/CsButton.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormSelect from '../../components/CsForm/CsFormSelect.vue';
import MainLayout from '../../layouts/MainLayout.vue';

export default {
  components: {
    MainLayout,
    CsButton,
    CsFormGroup,
    CsFormSelect,
  },
  data() {
    return {
      value: 'default',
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
    address() {
      return this.$route.query.address || '';
    },
    options() {
      const blocktime = getBlocktime(this.crypto, this.platform) || 600;
      const isMonero = this.cryptoId === 'monero@monero';
      const isKaspa = this.cryptoId === 'kaspa@kaspa';
      const defaultTime = isMonero
        ? ((10 * blocktime) / 60).toFixed()
        : (isKaspa ? '1' : ((6 * blocktime) / 60).toFixed());
      const fastTime = isMonero
        ? ((5 * blocktime) / 60).toFixed()
        : (isKaspa ? '0' : ((2 * blocktime) / 60).toFixed());
      return [
        {
          name: `${this.$t('default')} (${this.$t('~{time} min', { time: defaultTime })})`,
          value: 'default',
        },
        {
          name: `${this.$t('fast')} (${this.$t('~{time} min', { time: fastTime })})`,
          value: 'fast',
        },
      ];
    },
  },
  mounted() {
    if (!this.address || this.address === '123') {
      this.$router.replace({ name: 'crypto.send', params: { cryptoId: this.cryptoId } });
    }
  },
  methods: {
    confirm() {
      this.$router.push({
        name: 'crypto.send.amount',
        params: { cryptoId: this.cryptoId },
        query: {
          address: this.address,
          feeRate: this.value,
        },
      });
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Send {symbol}', { symbol: crypto?.symbol || '' })"
    :description="subtitle"
  >
    <CsFormGroup class="cs-send-fee__content">
      <CsFormSelect
        v-model="value"
        :options="options"
        :label="$t('Transaction speed')"
      />
      <div class="cs-send-fee__info">
        {{ $t('The higher the speed, the faster transaction is processed by the network.') }}
      </div>
    </CsFormGroup>
    <CsButton
      type="primary"
      @click="confirm"
    >
      {{ $t('Continue') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-send-fee {
    &__content {
      flex-grow: 1;
    }

    &__info {
      @include text-md;
    }
  }
</style>
