<script>
import CsListItem from '../../components/CsListItem.vue';
import CsListItems from '../../components/CsListItems.vue';
import CsSwitch from '../../components/CsSwitch.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { randomDelay } from '../../lib/delay.js';

const KEY = '_cs_high_security';

export default {
  components: {
    MainLayout,
    CsListItem,
    CsListItems,
    CsSwitch,
  },
  data() {
    return {
      isHighSecurityEnabled: localStorage.getItem(KEY) === '1',
      isLoading: false,
    };
  },
  methods: {
    async toggleHighSecurity() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        await randomDelay(700, 1100);
        this.isHighSecurityEnabled = !this.isHighSecurityEnabled;
        try {
          localStorage.setItem(KEY, this.isHighSecurityEnabled ? '1' : '0');
        } catch {}
      } finally {
        this.isLoading = false;
      }
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('PIN')">
    <CsListItems>
      <CsListItem
        :title="$t('High security')"
        :description="$t('Send coins, export private keys, remove account, security settings.')"
        :arrow="false"
      >
        <template #after>
          <CsSwitch
            :checked="isHighSecurityEnabled"
            :isLoading="isLoading"
            :aria-label="$t('High security')"
            @click="toggleHighSecurity"
          />
        </template>
      </CsListItem>
    </CsListItems>
  </MainLayout>
</template>
