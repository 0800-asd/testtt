<script>
import CsButton from '../../components/CsButton.vue';
import CsButtonGroup from '../../components/CsButtonGroup.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { state, setUserProfile } from '../../lib/store.js';
import { randomDelay } from '../../lib/delay.js';
import { isValidEmail, isValidUsername } from '../../lib/helpers.js';

export default {
  components: {
    MainLayout,
    CsButton,
    CsButtonGroup,
    CsFormGroup,
    CsFormInput,
  },
  data() {
    return {
      isLoading: false,
      username: state.user.username || '',
      email: state.user.email || '',
      errors: {},
    };
  },
  methods: {
    async save() {
      if (this.isLoading) return;
      this.errors = {};
      if (!isValidUsername(this.username)) {
        this.errors.username = this.$t('Invalid username');
        return;
      }
      if (this.email && !isValidEmail(this.email)) {
        this.errors.email = this.$t('Invalid email');
        return;
      }
      this.isLoading = true;
      try {
        await randomDelay(800, 1300);
        setUserProfile({
          username: this.username.trim(),
          email: this.email.trim(),
        });
        this.$router.replace({ name: 'settings' });
      } finally {
        this.isLoading = false;
      }
    },
    remove() {
      this.$router.push({ name: 'settings.account.remove' });
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Account')">
    <CsFormGroup class="cs-settings-account__content">
      <CsFormInput
        v-model="username"
        :error="errors.username"
        :label="$t('Your username')"
        :clear="true"
        @update:modelValue="errors.username = undefined"
      />
      <CsFormInput
        v-model="email"
        :error="errors.email"
        :label="$t('Gravatar email')"
        :clear="true"
        @update:modelValue="errors.email = undefined"
      />
      <div class="cs-settings-account__note">
        {{ $t('Gravatar (globally recognised avatar) is a service that lets you re-use the same avatar across websites and apps by specifying an email address.') }}
        <a @click="$safeOpen('https://gravatar.com/')">{{ $t('Create Gravatar.') }}</a>
      </div>
    </CsFormGroup>
    <CsButtonGroup>
      <CsButton
        type="primary"
        :isLoading="isLoading"
        @click="save"
      >
        {{ $t('Save') }}
      </CsButton>
      <CsButton
        type="danger-link"
        @click="remove"
      >
        {{ $t('Remove account') }}
      </CsButton>
    </CsButtonGroup>
  </MainLayout>
</template>

<style lang="scss">
  .cs-settings-account {
    &__content {
      flex-grow: 1;
    }

    &__note {
      @include text-md;
    }
  }
</style>
