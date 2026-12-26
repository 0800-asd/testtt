<script>
import CsButton from '../../components/CsButton.vue';
import CsLoader from '../../components/CsLoader.vue';
import MainLayout from '../../layouts/MainLayout.vue';
import { randomDelay } from '../../lib/delay.js';

import DeleteIcon from '../../assets/svg/delete.svg';

const KEY = '_cs_hardware_keys_v1';

function loadKeys() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export default {
  components: {
    MainLayout,
    CsButton,
    CsLoader,
    DeleteIcon,
  },
  data() {
    return {
      MAX_AUTHENTICATORS: 10,
      isLoading: true,
      isAdding: false,
      keys: [],
    };
  },
  async mounted() {
    await this.loadKeys();
  },
  methods: {
    async add() {
      if (this.isAdding) return;
      this.isAdding = true;
      try {
        await randomDelay(1300, 1900);
        const bytes = new Uint8Array(16);
        globalThis.crypto.getRandomValues(bytes);
        const credentialID = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
        this.keys.push({
          credentialID,
          date: Date.now(),
          name: this.$d(new Date(), 'hardware').replace(',', ''),
        });
        this.save();
      } finally {
        this.isAdding = false;
      }
    },
    remove(credentialID) {
      this.keys = this.keys.filter((item) => item.credentialID !== credentialID);
      this.save();
    },
    async loadKeys() {
      this.isLoading = true;
      await randomDelay(800, 1200);
      this.keys = loadKeys().map((item) => ({
        ...item,
        name: this.$d(new Date(item.date), 'hardware').replace(',', ''),
      }));
      this.isLoading = false;
    },
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.keys));
      } catch {}
    },
  },
};
</script>

<template>
  <MainLayout :title="$t('Hardware security')">
    <CsLoader v-if="isLoading" />
    <template v-else>
      <div class="cs-settings-hardware__hardware-keys">
        <div v-if="keys.length">
          <div class="cs-settings-hardware__header">
            {{ $t('Hardware keys') }}
          </div>
          <div class="cs-settings-hardware__list">
            <div
              v-for="item in keys"
              :key="item.credentialID"
              :title="item.name"
              class="cs-settings-hardware__row"
            >
              {{ item.name }}
              <CsButton
                class="cs-settings-hardware__delete"
                @click="remove(item.credentialID)"
              >
                <DeleteIcon />
              </CsButton>
            </div>
          </div>
        </div>
        <div v-else>
          {{ $t('You do not have any hardware keys yet.') }}
        </div>
      </div>
      <CsButton
        v-if="keys.length < MAX_AUTHENTICATORS"
        type="primary"
        :isLoading="isAdding"
        @click="add"
      >
        {{ $t('Add hardware key') }}
      </CsButton>
    </template>
  </MainLayout>
</template>

<style lang="scss">
  .cs-settings-hardware {
    &__hardware-keys {
      @include text-md;
      flex-grow: 1;
    }

    &__header {
      @include text-sm;
      margin-bottom: var(--spacing-2xs);
      color: var(--color-secondary);
    }

    &__list {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-2xs);
    }

    &__row {
      display: flex;
      height: 3.5rem;
      align-items: center;
      justify-content: space-between;
    }

    &__delete {
      width: var(--spacing-xl);
      height: var(--spacing-xl);
    }
  }
</style>
