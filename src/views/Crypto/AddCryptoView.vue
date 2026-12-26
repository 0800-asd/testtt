<script>
import { cryptoSubtitleWithSymbol } from '../../lib/helpers.js';
import { randomDelay } from '../../lib/delay.js';
import { getAddableCryptos, getPlatform, getHolding, addHolding } from '../../lib/store.js';

import CsCryptoList from '../../components/CsCryptoList.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import MainLayout from '../../layouts/MainLayout.vue';

import SearchIcon from '../../assets/svg/search.svg';

export default {
  components: {
    MainLayout,
    CsCryptoList,
    CsFormInput,
    SearchIcon,
  },
  data() {
    const addedIds = new Set();
    const cryptos = getAddableCryptos()
      .filter((crypto) => {
        if (getHolding(crypto._id)) return false;
        return true;
      })
      .map((crypto) => {
        const platform = getPlatform(crypto);
        return {
          title: crypto.name,
          subtitle: cryptoSubtitleWithSymbol({ crypto, platform }),
          crypto,
          platform,
        };
      });
    return {
      query: '',
      isLoading: false,
      coinsList: cryptos.filter((item) => item.crypto.type === 'coin'),
      tokensList: cryptos.filter((item) => item.crypto.type === 'token'),
    };
  },
  computed: {
    normalizedQuery() {
      return this.query.trim().toLowerCase();
    },
    coins() {
      if (!this.normalizedQuery) return this.coinsList;
      return this.coinsList.filter((item) => this.matches(item, this.normalizedQuery));
    },
    tokens() {
      if (!this.normalizedQuery) return this.tokensList.slice(0, 60);
      return this.tokensList.filter((item) => this.matches(item, this.normalizedQuery));
    },
    hasResults() {
      return this.coins.length > 0 || this.tokens.length > 0;
    },
  },
  methods: {
    matches(item, query) {
      const crypto = item.crypto;
      return crypto.name.toLowerCase().includes(query)
        || crypto.symbol.toLowerCase().includes(query)
        || crypto._id.toLowerCase().includes(query)
        || (crypto.address && crypto.address.toLowerCase() === query);
    },
    async select(cryptoId) {
      if (this.isLoading) return;
      this.isLoading = true;
      await randomDelay(800, 1300);
      addHolding(cryptoId, '0');
      this.$router.replace({
        name: 'crypto',
        params: { cryptoId },
      });
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Add crypto')"
    wide
  >
    <div class="cs-add-crypto__actions">
      <div class="cs-add-crypto__action-search">
        <CsFormInput
          v-model="query"
          class="cs-add-crypto__action-input"
          :placeholder="$t('Search')"
          :ariaLabel="$t('Search')"
          small
          clear
        >
          <template #before>
            <SearchIcon />
          </template>
        </CsFormInput>
      </div>
    </div>
    <div
      v-if="!hasResults"
      class="cs-add-crypto__message"
    >
      {{ $t('No coins or tokens found.') }}
    </div>
    <CsCryptoList
      :header="$t('Coins')"
      class="cs-add-crypto__list"
      :items="coins"
      :isLoading="isLoading"
      columns
      @select="select"
    />
    <CsCryptoList
      :header="$t('Tokens')"
      class="cs-add-crypto__list cs-add-crypto__list--last"
      :items="tokens"
      :isLoading="isLoading"
      columns
      @select="select"
    />
  </MainLayout>
</template>

<style lang="scss">
  .cs-add-crypto {
    &__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      margin-bottom: var(--spacing-3xl);
      @include breakpoint(lg) {
        flex-wrap: nowrap;
      }
    }

    &__action-search {
      flex-basis: 100%;
    }

    &__message {
      @include text-md;
    }

    &__list {
      flex-shrink: 0;
    }
  }
</style>
