<script>
import AuthStepLayout from '../layouts/AuthStepLayout.vue';
import CsPin from './CsPin.vue';

export default {
  components: {
    AuthStepLayout,
    CsPin,
  },
  props: {
    setup: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['unlocked', 'logout'],
  methods: {
    success(pin) {
      this.$emit('unlocked', pin);
    },
    logout() {
      this.$emit('logout');
    },
  },
};
</script>

<template>
  <AuthStepLayout
    v-if="setup"
    :title="$t('Set a PIN')"
    :description="$t('for quick access')"
    :showBack="false"
    centered
  >
    <CsPin
      mode="setup"
      :onSuccess="success"
    />
  </AuthStepLayout>
  <AuthStepLayout
    v-else
    :title="$t('Enter your PIN')"
    :showBack="false"
    centered
  >
    <CsPin
      mode="unlock"
      logoutButton
      :onSuccess="success"
      :onLogout="logout"
    />
  </AuthStepLayout>
</template>
