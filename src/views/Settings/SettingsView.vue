<script>
import {
  state,
  setCurrency,
  setTheme,
  setLanguage,
  clearPortfolio,
} from '../../lib/store.js';
import { languages } from '../../lib/i18n.js';
import { currencies } from '../../lib/currencies.js';
import { APP_VERSION, UI_VERSION } from '../../lib/version.js';

import CsAvatar from '../../components/CsAvatar.vue';
import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsListItem from '../../components/CsListItem.vue';
import CsListItemDropdown from '../../components/CsListItemDropdown.vue';
import CsListItems from '../../components/CsListItems.vue';
import CsModal from '../../components/CsModal.vue';
import MainLayout from '../../layouts/MainLayout.vue';

export default {
  components: {
    MainLayout,
    CsAvatar,
    CsButton,
    CsButtonGroup,
    CsListItem,
    CsListItemDropdown,
    CsListItems,
    CsModal,
  },
  data() {
    return {
      currency: state.currency,
      language: state.language,
      theme: state.theme,
      showReset: false,
      currencies: currencies.map((currency) => ({ value: currency, name: currency })),
      languages,
    };
  },
  computed: {
    themes() {
      return [
        { name: this.$t('System'), value: 'system' },
        { name: this.$t('Light'), value: 'light' },
        { name: this.$t('Dark'), value: 'dark' },
      ];
    },
    version() {
      return `v${APP_VERSION} · CoinSpace UI ${UI_VERSION}`;
    },
  },
  watch: {
    currency(value) {
      setCurrency(value);
    },
    language(value) {
      setLanguage(value);
    },
    theme(value) {
      setTheme(value);
    },
  },
  methods: {
    support() {
      this.$safeOpen('https://support.coin.space/hc/en-us/sections/115000511287-FAQ');
    },
    reset() {
      clearPortfolio();
      this.showReset = false;
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Settings')">
    <div class="cs-settings__header">
      <CsAvatar
        class="cs-settings__header-avatar"
        :avatar="$user.avatar"
        own
        :size="80"
        :alt="$t('Settings')"
      />
      <div class="cs-settings__header-username">
        Coin Wallet
      </div>
    </div>

    <CsListItems :title="$t('General')">
      <CsListItem :title="$t('Local currency')">
        <template #after>
          <CsListItemDropdown
            v-model="currency"
            :options="currencies"
            :aria-label="$t('Local currency')"
          />
        </template>
      </CsListItem>
      <CsListItem :title="$t('Language')">
        <template #after>
          <CsListItemDropdown
            v-model="language"
            :options="languages"
            :aria-label="$t('Language')"
          />
        </template>
      </CsListItem>
      <CsListItem :title="$t('Theme')">
        <template #after>
          <CsListItemDropdown
            v-model="theme"
            :options="themes"
            :aria-label="$t('Theme')"
          />
        </template>
      </CsListItem>
    </CsListItems>

    <CsListItems :title="$t('Data')">
      <CsListItem
        :title="$t('Prices')"
        :description="$t('Live prices from CoinSpace')"
        :arrow="false"
      />
      <CsListItem
        :title="$t('Reset data')"
        type="danger"
        :arrow="false"
        @click="showReset = true"
      />
    </CsListItems>

    <CsListItems :title="$t('About')">
      <CsListItem
        :title="$t('About Coin Wallet')"
        :description="$t('Holdings and activity are stored only on this device.')"
        :arrow="false"
      />
      <CsListItem
        :title="$t('Support')"
        @click="support"
      />
    </CsListItems>

    <CsModal
      :show="showReset"
      :title="$t('Reset data')"
      @close="showReset = false"
    >
      <div>
        {{ $t('Delete all holdings and activity?') }}
      </div>
      <template #footer>
        <CsButtonGroup>
          <CsButton
            type="danger-light"
            @click="reset"
          >
            {{ $t('Reset data') }}
          </CsButton>
          <CsButton
            type="primary-link"
            @click="showReset = false"
          >
            {{ $t('Cancel') }}
          </CsButton>
        </CsButtonGroup>
      </template>
    </CsModal>

    <div class="cs-settings__version">
      {{ version }}
    </div>
  </MainLayout>
</template>

<style lang="scss">
  .cs-settings {
    &__header {
      z-index: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--spacing-xs);
    }

    &__header-avatar {
      z-index: -1;
      width: var(--spacing-6xl);
      height: var(--spacing-6xl);
      margin-bottom: var(--spacing-sm);
    }

    &__header-username {
      @include text-md;
      @include text-bold;
      @include ellipsis;
      max-width: 100%;
    }

    &__header-subtitle {
      @include text-sm;
      color: var(--color-secondary);
    }

    &__version {
      @include text-sm;
      color: var(--color-secondary);
      text-align: center;
    }
  }
</style>
