<script>
import CsAvatar from '../../components/CsAvatar.vue';
import CsButton from '../../components/CsButton.vue';
import CsListItem from '../../components/CsListItem.vue';
import CsListItemDropdown from '../../components/CsListItemDropdown.vue';
import CsListItems from '../../components/CsListItems.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { currencies } from '../../lib/currencies.js';
import { PRETTY_VERSION } from '../../lib/version.js';
import { languages } from '../../lib/i18n.js';
import { state, setCurrency, setLanguage, setTheme } from '../../lib/store.js';

export default {
  components: {
    MainLayout,
    CsAvatar,
    CsButton,
    CsListItem,
    CsListItemDropdown,
    CsListItems,
  },
  data() {
    return {
      version: PRETTY_VERSION,
      currency: state.currency,
      currencies: currencies.map((currency) => ({ value: currency, name: currency })),
      language: state.language,
      languages,
      theme: state.theme,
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
    securityPinTitle() {
      return this.$t('PIN');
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
    logout() {
      window.dispatchEvent(new Event('cs-logout'));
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
        :class="{ 'cs-settings__header-avatar--tor': $isOnion }"
        :size="80"
        :alt="$t('Account')"
      />
      <div
        v-if="$user.username"
        class="cs-settings__header-username"
      >
        {{ $user.username }}
      </div>
      <CsButton
        class="cs-settings__header-button"
        type="primary-light"
        small
        @click="$router.push({ name: 'settings.account' })"
      >
        {{ $t('Edit') }}
      </CsButton>
    </div>
    <CsListItems :title="$t('General')">
      <CsListItem
        :title="$t('Local currency')"
      >
        <template #after>
          <CsListItemDropdown
            v-model="currency"
            :options="currencies"
            :aria-label="$t('Local currency')"
          />
        </template>
      </CsListItem>
      <CsListItem
        :title="$t('Language')"
      >
        <template #after>
          <CsListItemDropdown
            v-model="language"
            :options="languages"
            :aria-label="$t('Language')"
          />
        </template>
      </CsListItem>
      <CsListItem
        :title="$t('Theme')"
      >
        <template #after>
          <CsListItemDropdown
            v-model="theme"
            :options="themes"
            :aria-label="$t('Theme')"
          />
        </template>
      </CsListItem>
    </CsListItems>

    <CsListItems :title="$t('Connections')">
      <CsListItem
        :title="$t('WalletConnect')"
        @click="$router.push({ name: 'settings.walletconnect' })"
      />
    </CsListItems>

    <CsListItems :title="$t('Security')">
      <CsListItem
        :title="securityPinTitle"
        @click="$router.push({ name: 'settings.pin' })"
      />
      <CsListItem
        :title="$t('Hardware security')"
        @click="$router.push({ name: 'settings.hardware' })"
      />
    </CsListItems>

    <CsListItems :title="$t('Privacy')">
      <CsListItem
        :title="$t('Tor')"
        @click="$router.push({ name: 'settings.tor' })"
      />
    </CsListItems>

    <CsListItems :title="$t('Support')">
      <CsListItem
        :title="$t('Support (English)')"
        @click="support"
      />
    </CsListItems>

    <CsListItems :title="$t('About')">
      <CsListItem
        :title="$t('Terms of Service')"
        @click="$safeOpen(`${$account.siteUrl}terms-of-service/`)"
      />
      <CsListItem
        :title="$t('Privacy Policy')"
        @click="$safeOpen(`${$account.siteUrl}privacy-policy/`)"
      />
    </CsListItems>

    <CsListItems>
      <CsListItem
        :arrow="false"
        type="danger"
        :title="$t('Log out')"
        class="cs-settings__logout"
        @click="logout"
      />
    </CsListItems>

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
      gap: var(--spacing-lg);
    }

    &__header-avatar {
      z-index: -1;
      width: var(--spacing-6xl);
      height: var(--spacing-6xl);
    }

    &__header-avatar--tor {
      outline: 2px solid #8a2be2;
      outline-offset: -2px;
    }

    &__header-username {
      @include text-md;
      @include ellipsis;
      max-width: 100%;
    }

    &__version {
      @include text-sm;
      color: var(--color-secondary);
      text-align: center;
    }
  }
</style>
