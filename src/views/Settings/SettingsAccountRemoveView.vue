<script>
import CsButton from '../../components/CsButton.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { randomDelay } from '../../lib/delay.js';
import { setUserProfile } from '../../lib/store.js';

export default {
  components: {
    MainLayout,
    CsButton,
  },
  data() {
    return {
      isLoading: false,
    };
  },
  methods: {
    async remove() {
      if (this.isLoading) return;
      this.isLoading = true;
      await randomDelay(900, 1400);
      setUserProfile({ username: '', email: '' });
      this.$router.replace({ name: 'home' });
      window.dispatchEvent(new Event('cs-logout'));
      this.isLoading = false;
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Remove account')">
    <div class="cs-settings-account-remove__container">
      <div class="cs-settings-account-remove__note">
        {{ $t('Are you sure you want to remove your account? You cannot undo this action.') }}
      </div>
    </div>
    <CsButton
      type="danger-light"
      :isLoading="isLoading"
      @click="remove"
    >
      {{ $t('Remove account') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-settings-account-remove {
    &__container {
      flex-grow: 1;
    }

    &__note {
      @include text-md;
    }
  }
</style>
