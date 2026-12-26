<script>
import { cryptoSubtitle } from '../../lib/helpers.js';
import { getCrypto, getPlatform } from '../../lib/store.js';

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
      const monero = this.cryptoId === 'monero@monero';
      const blocktime = monero ? 120 : 600;
      const minutes = (blocks) => (blocks * blocktime / 60).toFixed();
      return [
        {
          name: `${this.$t('default')} (${this.$t('~{time} min', { time: minutes(10) })})`,
          value: 'default',
        },
        {
          name: `${this.$t('fast')} (${this.$t('~{time} min', { time: minutes(5) })})`,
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
