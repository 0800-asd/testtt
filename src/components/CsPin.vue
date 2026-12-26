<script>
import CsButton from './CsButton.vue';
import { onShowOnHide } from '../lib/mixins.js';
import { setPin, verifyPin } from '../lib/pin.js';
import { randomDelay, sleep } from '../lib/delay.js';

export default {
  components: {
    CsButton,
  },
  mixins: [onShowOnHide],
  props: {
    mode: {
      type: String,
      default: 'setup', // setup | unlock
    },
    logoutButton: {
      type: Boolean,
      default: false,
    },
    onSuccess: {
      type: Function,
      default: undefined,
    },
    onLogout: {
      type: Function,
      default: undefined,
    },
  },
  data() {
    return {
      value: '',
      isLoading: false,
      isWrong: false,
      isSuccess: false,
      queue: [],
      processing: false,
      pressedKey: null,
      error: undefined,
    };
  },
  watch: {
    async value(value) {
      if (value.length === 4) {
        // Pequeña pausa antes de procesar el PIN, como en la app real.
        await sleep(260);
        if (this.value !== value) return;
        await this.confirm(value);
      }
    },
  },
  onShow() {
    window.addEventListener('keydown', this.keydown);
  },
  onHide() {
    window.removeEventListener('keydown', this.keydown);
  },
  methods: {
    // Escritura ágil: cada dígito aparece con una pequeña animación (~0,12 s),
    // pero los toques rápidos se encolan para no perder ninguno.
    enter(number) {
      if (this.isLoading) return;
      const pending = this.value.length + this.queue.length + (this.pressedKey !== null ? 1 : 0);
      if (pending >= 4) return;
      this.error = undefined;
      this.queue.push(Number(number));
      this.processQueue();
    },
    async processQueue() {
      if (this.processing) return;
      this.processing = true;
      try {
        while (this.queue.length && this.value.length < 4) {
          const number = this.queue.shift();
          this.pressedKey = number;
          await randomDelay(90, 160);
          this.pressedKey = null;
          if (this.value.length < 4) {
            this.value += String(number);
            window.taptic?.tap();
          }
        }
      } finally {
        this.processing = false;
      }
    },
    backspace() {
      if (this.isLoading) return;
      this.queue = [];
      if (!this.value.length) return;
      this.value = this.value.slice(0, -1);
      window.taptic?.tap();
    },
    keydown({ key }) {
      if (/\d/.test(key)) {
        this.enter(Number(key));
        return;
      }
      if (key === 'Backspace') {
        this.backspace();
      }
      if (key === 'Escape' && this.logoutButton) {
        this.logout();
      }
    },
    logout() {
      if (this.isLoading) return;
      if (this.onLogout) {
        this.onLogout();
      }
    },
    async confirm(pin) {
      if (this.isLoading) return;
      this.isLoading = true;
      this.isSuccess = false;
      try {
        if (this.mode === 'setup') {
          // Guardar PIN con un pequeño tiempo de espera/carga.
          await Promise.all([setPin(pin), randomDelay(1400, 2000)]);
          await this._onSuccess(pin);
        } else {
          // Desbloqueo lento: se comprueba el PIN tras una espera con puntos animados.
          const [ok] = await Promise.all([
            verifyPin(pin),
            randomDelay(1900, 2800),
          ]);
          if (!ok) {
            this.isLoading = false;
            this.isWrong = true;
            this.value = '';
            window.taptic?.error();
            setTimeout(() => {
              this.isWrong = false;
            }, 700);
            return;
          }
          await this._onSuccess(pin);
        }
      } catch (err) {
        console.error(err);
        this.error = this.$t('Something went wrong');
        this.value = '';
      } finally {
        if (!this.isSuccess) this.isLoading = false;
      }
    },
    async _onSuccess(...args) {
      await this.onSuccess?.(...args);
      this.isSuccess = true;
    },
  },
};
</script>

<template>
  <div
    class="cs-pin__dots"
    :class="{
      'cs-pin__dots--loading': isLoading,
      'cs-pin__dots--wrong': isWrong
    }"
  >
    <span
      v-if="error && !isLoading"
      class="cs-pin__error"
    >
      {{ error }}
    </span>
    <template v-else>
      <div
        class="cs-pin__dot"
        :class="{ 'cs-pin__dot--active': value.length > 0 }"
      />
      <div
        class="cs-pin__dot"
        :class="{ 'cs-pin__dot--active': value.length > 1 }"
      />
      <div
        class="cs-pin__dot"
        :class="{ 'cs-pin__dot--active': value.length > 2 }"
      />
      <div
        class="cs-pin__dot"
        :class="{ 'cs-pin__dot--active': value.length > 3 }"
      />
    </template>
  </div>
  <div class="cs-pin__keyboard">
    <div
      class="cs-pin__row"
      dir="ltr"
    >
      <CsButton
        v-for="number in [1, 2, 3]"
        :key="number"
        class="cs-pin__key"
        :class="{ 'cs-pin__key--pressed': pressedKey === number }"
        type="secondary"
        @click="enter(number)"
      >
        {{ number }}
      </CsButton>
    </div>
    <div
      class="cs-pin__row"
      dir="ltr"
    >
      <CsButton
        v-for="number in [4, 5, 6]"
        :key="number"
        type="secondary"
        class="cs-pin__key"
        :class="{ 'cs-pin__key--pressed': pressedKey === number }"
        @click="enter(number)"
      >
        {{ number }}
      </CsButton>
    </div>
    <div
      class="cs-pin__row"
      dir="ltr"
    >
      <CsButton
        v-for="number in [7, 8, 9]"
        :key="number"
        type="secondary"
        class="cs-pin__key"
        :class="{ 'cs-pin__key--pressed': pressedKey === number }"
        @click="enter(number)"
      >
        {{ number }}
      </CsButton>
    </div>
    <div class="cs-pin__row">
      <CsButton
        v-if="logoutButton"
        class="cs-pin__key cs-pin__key--named"
        @click="logout"
      >
        {{ $t('Log out') }}
      </CsButton>
      <div
        v-else
        class="cs-pin__key cs-pin__key--disabled"
      />
      <CsButton
        class="cs-pin__key"
        :class="{ 'cs-pin__key--pressed': pressedKey === 0 }"
        type="secondary"
        @click="enter(0)"
      >
        0
      </CsButton>
      <CsButton
        v-if="value.length"
        class="cs-pin__key cs-pin__key--named"
        @click="backspace"
      >
        {{ $t('Delete') }}
      </CsButton>
      <div
        v-else
        class="cs-pin__key cs-pin__key--disabled"
      />
    </div>
  </div>
</template>

<style lang="scss">
  .cs-pin {
    &__dots {
      display: flex;
      flex-grow: 1;
      align-items: center;
      justify-content: center;
      gap: var(--spacing-lg);

      &--wrong {
        animation: shake-x 0.7s;
      }

      &--loading {
        .cs-pin__dot {
          background-color: var(--color-primary-brand);
        }

        .cs-pin__dot:nth-child(1) {
          animation: pulse-4 0.6s ease-in-out alternate infinite;
        }

        .cs-pin__dot:nth-child(2) {
          animation: pulse-4 0.6s ease-in-out alternate 0.2s infinite;
        }

        .cs-pin__dot:nth-child(3) {
          animation: pulse-4 0.6s ease-in-out alternate 0.4s infinite;
        }

        .cs-pin__dot:nth-child(4) {
          animation: pulse-4 0.6s ease-in-out alternate 0.6s infinite;
        }
      }
    }

    &__dot {
      width: var(--spacing-md);
      height: var(--spacing-md);
      border-radius: 50%;
      background-color: var(--color-neutral);

      &--active {
        animation: scale-dot 0.2s;
        background-color: var(--color-primary-brand);
        opacity: 1;
      }
    }

    &__keyboard {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-sm);
    }

    &__row {
      display: flex;
      justify-content: center;
      gap: var(--spacing-lg);
    }

    &__key {
      @include text-xl;
      width: var(--spacing-6xl);
      height: var(--spacing-6xl);
      border-radius: 50%;
      font-weight: var(--font-weight-regular);

      &--pressed {
        background-color: var(--color-primary-light);
        color: var(--color-primary);
      }

      &--disabled {
        background-color: transparent;
        pointer-events: none;
      }

      &--named {
        @include text-sm;
      }
    }

    &__error {
      @include text-md;
      text-align: center;
    }
  }
</style>
