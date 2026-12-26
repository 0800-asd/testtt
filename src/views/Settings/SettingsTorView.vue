<script>
import CsListItem from '../../components/CsListItem.vue';
import CsListItems from '../../components/CsListItems.vue';
import CsSwitch from '../../components/CsSwitch.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { toggleOnion } from '../../lib/store.js';
import { randomDelay } from '../../lib/delay.js';

export default {
  components: {
    MainLayout,
    CsListItems,
    CsListItem,
    CsSwitch,
  },
  data() {
    return {
      isLoading: false,
    };
  },
  methods: {
    async toggleOnion() {
      if (this.isLoading) return;
      this.isLoading = true;
      try {
        await randomDelay(600, 1000);
        toggleOnion();
      } finally {
        this.isLoading = false;
      }
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Tor')">
    <CsListItems>
      <CsListItem
        :title="$t('Tor')"
        :description="$t('Route traffic through Tor network. Ensure that your Tor VPN is active.')"
        :arrow="false"
      >
        <template #after>
          <CsSwitch
            :checked="$isOnion"
            :isLoading="isLoading"
            :aria-label="$t('Tor')"
            @click="toggleOnion"
          />
        </template>
      </CsListItem>
    </CsListItems>
  </MainLayout>
</template>
