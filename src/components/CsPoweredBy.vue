<script>
import { safeOpen } from '../lib/helpers.js';

export default {
  props: {
    powered: {
      type: Object,
      required: true,
    },
  },
  methods: {
    open() {
      if (this.powered?.url) {
        return safeOpen(this.powered.url);
      }
    },
  },
};
</script>

<template>
  <div
    class="&"
    @click="open"
  >
    <span>{{ $t('Powered by') + ' ' }}</span><img
      v-if="powered.logo?.[$resolvedTheme]"
      :src="powered.logo[$resolvedTheme]"
      :alt="powered.name"
      loading="lazy"
    ><span>{{ ' ' + powered.name }}</span>
  </div>
</template>

<style lang="scss">
  .#{ $filename } {
    @include text-xs;
    color: var(--color-secondary);
    cursor: pointer;
    text-align: center;

    img {
      display: inline-block;
      width: var(--spacing-lg);
      vertical-align: middle;
    }
  }
</style>
