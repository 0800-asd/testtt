<script>
import CsFormElement from './CsForm/CsFormElement.vue';

import TrailingIcon from '../assets/svg/trailing.svg';

export default {
  components: {
    CsFormElement,
    TrailingIcon,
  },
  props: {
    value: {
      type: String,
      default: '',
    },
    label: {
      type: String,
      default: '',
    },
    error: {
      type: [Boolean, String],
      default: false,
    },
    info: {
      type: Boolean,
      default: false,
    },
    writable: {
      type: Boolean,
      default: true,
    },
  },
};
</script>

<template>
  <CsFormElement
    class="&"
    v-bind="$props"
  >
    <div
      v-if="$slots.before"
      class="&__icon-before"
    >
      <slot name="before" />
    </div>
    <div class="&__text">
      {{ value }}
      <input
        class="&__input"
        :class="{ '&__input--writable': writable }"
        type="text"
        readonly
        @keydown.enter.prevent="$event.target.click()"
        @keydown.space.prevent
        @keyup.space="$event.target.click()"
      >
    </div>
    <div
      v-if="writable"
      class="&__icon-after"
    >
      <TrailingIcon />
    </div>
  </CsFormElement>
</template>

<style lang="scss">
  .#{ $filename } {
    &__text {
      position: relative;
      flex-grow: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    &__input {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      width: 100%;
      height: 100%;
      opacity: 0;
      cursor: default;

      &--writable {
        cursor: pointer;
      }
    }

    &__icon-before,
    &__icon-after {
      width: var(--spacing-xl);
      height: var(--spacing-xl);
      flex-shrink: 0;
    }
  }
</style>
