<script>
import Amount from '../../lib/Amount.js';
import { state, getCrypto, getTransaction, updateTransaction, fetchFreshMoneroTx } from '../../lib/store.js';
import {
  lookupMoneroTx,
  findMoneroTxNearTime,
  isValidMoneroTxHash,
} from '../../lib/monero.js';
import { withMinDelay } from '../../lib/delay.js';

import CsButton from '../../components/CsButton.vue';
import CsFormElement from '../../components/CsForm/CsFormElement.vue';
import CsFormGroup from '../../components/CsForm/CsFormGroup.vue';
import CsFormInput from '../../components/CsForm/CsFormInput.vue';
import CsFormSelect from '../../components/CsForm/CsFormSelect.vue';
import MainLayout from '../../layouts/MainLayout.vue';

function pad(value) {
  return String(value).padStart(2, '0');
}

function toDateTimeLocal(timestamp) {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.getTime();
}

export default {
  components: {
    MainLayout,
    CsButton,
    CsFormElement,
    CsFormGroup,
    CsFormInput,
    CsFormSelect,
  },
  data() {
    return {
      originalTxId: '',
      initialTxid: '',
      isSwap: false,
      type: 'received',
      amount: '',
      dateTime: '',
      fee: '',
      from: '',
      to: '',
      txid: '',
      foundHash: '',
      foundTimestamp: null,
      dateEdited: false,
      feeEdited: false,
      errors: {
        amount: undefined,
        date: undefined,
        fee: undefined,
        txid: undefined,
      },
      isSearching: false,
      isSaving: false,
    };
  },
  computed: {
    cryptoId() {
      return this.$route.params.cryptoId;
    },
    txidParam() {
      return this.$route.params.txid;
    },
    crypto() {
      return getCrypto(this.cryptoId);
    },
    isMonero() {
      return this.cryptoId === 'monero@monero';
    },
    typeOptions() {
      return [
        { name: this.$t('Received'), value: 'received' },
        { name: this.$t('Sent'), value: 'sent' },
      ];
    },
    showFrom() {
      return !this.isSwap && this.type === 'received';
    },
    showTo() {
      return !this.isSwap && this.type === 'sent';
    },
  },
  created() {
    const tx = getTransaction(this.cryptoId, this.txidParam);
    if (!tx || !this.crypto) {
      this.$router.replace({ name: 'crypto.history', params: { cryptoId: this.cryptoId } });
      return;
    }
    this.originalTxId = tx.id;
    this.initialTxid = tx.txid || tx.id || '';
    this.isSwap = tx.type === 'swap';
    this.type = tx.incoming ? 'received' : 'sent';
    this.amount = tx.amount || '';
    this.dateTime = toDateTimeLocal(tx.timestamp);
    this.fee = tx.fee ?? '';
    this.from = tx.from === 'stealth' ? this.$t('Stealth address') : (tx.from || '');
    this.to = tx.to || '';
    this.txid = this.initialTxid;
    if (this.isMonero && tx.verified && tx.timestampSynced) {
      this.foundHash = this.initialTxid;
      this.foundTimestamp = tx.timestamp;
    }
  },
  methods: {
    onTxidInput() {
      this.errors.txid = undefined;
      this.foundHash = '';
      this.foundTimestamp = null;
      // Al escribir una TXID, esa TXID manda sobre la fecha editada.
      this.dateEdited = false;
    },
    onDateInput() {
      this.errors.date = undefined;
      this.dateEdited = true;
    },
    onFeeInput() {
      this.errors.fee = undefined;
      this.feeEdited = true;
    },
    async searchMoneroTx() {
      if (this.isSearching) return;
      this.errors.txid = undefined;
      const value = String(this.txid || '').trim().toLowerCase();
      this.isSearching = true;
      try {
        let real;
        if (!value) {
          real = await withMinDelay(fetchFreshMoneroTx(), 1300);
        } else {
          if (!isValidMoneroTxHash(value)) {
            const err = new Error('Invalid transaction ID');
            err.code = 'INVALID';
            throw err;
          }
          real = await withMinDelay(lookupMoneroTx(value), 1100);
        }
        this.txid = real.hash;
        this.dateTime = toDateTimeLocal(real.timestamp);
        try {
          this.fee = new Amount(BigInt(Math.round(real.feeAtomic)), this.crypto.decimals).toString();
        } catch {}
        this.foundHash = real.hash;
        this.foundTimestamp = real.timestamp;
        this.dateEdited = false;
        this.feeEdited = false;
      } catch (err) {
        this.foundHash = '';
        this.foundTimestamp = null;
        if (err.code === 'INVALID') {
          this.errors.txid = this.$t('Invalid transaction ID');
        } else if (err.code === 'NOT_FOUND') {
          this.errors.txid = this.$t('Transaction not found');
        } else {
          console.error(err);
          this.errors.txid = this.$t('Something went wrong');
        }
      } finally {
        this.isSearching = false;
      }
    },
    async save() {
      if (this.isSaving) return;
      this.errors = { amount: undefined, date: undefined, fee: undefined, txid: undefined };
      const amountRaw = String(this.amount || '').trim().replace(',', '.');
      if (!/^\d+(\.\d+)?$/.test(amountRaw) || Number(amountRaw) <= 0) {
        this.errors.amount = this.$t('Invalid amount');
        return;
      }
      const amountFraction = amountRaw.split('.')[1] || '';
      if (amountFraction.length > this.crypto.decimals) {
        this.errors.amount = this.$t('Invalid amount');
        return;
      }
      const parsedDate = fromDateTimeLocal(this.dateTime);
      if (parsedDate === null) {
        this.errors.date = this.$t('Invalid date');
        return;
      }
      let feeRaw = this.isSwap ? '0' : String(this.fee ?? '').trim().replace(',', '.');
      if (feeRaw === '') feeRaw = '0';
      if (!/^\d+(\.\d+)?$/.test(feeRaw)) {
        this.errors.fee = this.$t('Invalid value');
        return;
      }
      let newTxid = String(this.txid || '').trim();
      if (!newTxid) {
        this.errors.txid = this.$t('Invalid transaction ID');
        return;
      }
      if (this.isMonero && !isValidMoneroTxHash(newTxid)) {
        this.errors.txid = this.$t('Invalid transaction ID');
        return;
      }

      this.isSaving = true;
      try {
        let timestamp = parsedDate;
        let verified;
        let resolvedFee;

        if (this.isMonero) {
          let real;
          if (this.dateEdited) {
            // El usuario cambió la fecha: se elige una TXID real de un bloque cercano a esa fecha.
            // Así la fecha mostrada y la TXID siempre concuerdan.
            const exclude = state.transactions
              .filter((item) => item.cryptoId === this.cryptoId && item.id !== this.originalTxId && item.txid !== this.originalTxId)
              .map((item) => item.txid || item.id);
            real = await withMinDelay(findMoneroTxNearTime(parsedDate, exclude), 1200);
            resolvedFee = new Amount(BigInt(Math.round(real.feeAtomic)), this.crypto.decimals).toString();
          } else if (this.foundHash === newTxid && this.foundTimestamp !== null) {
            // TXID ya validada (al abrir una tx verificada o al pulsar Buscar).
            real = { hash: newTxid, timestamp: this.foundTimestamp };
          } else {
            // Se validó/tecleó una TXID: su fecha real manda sobre la fecha del formulario.
            try {
              real = await withMinDelay(lookupMoneroTx(newTxid), 1000);
              resolvedFee = new Amount(BigInt(Math.round(real.feeAtomic)), this.crypto.decimals).toString();
            } catch (err) {
              if (err.code === 'NOT_FOUND') {
                this.errors.txid = this.$t('Transaction not found');
              } else if (err.code === 'INVALID') {
                this.errors.txid = this.$t('Invalid transaction ID');
              } else {
                console.error(err);
                this.errors.txid = this.$t('Something went wrong');
              }
              return;
            }
          }
          newTxid = real.hash;
          timestamp = real.timestamp;
          verified = true;
          // Mantener el formulario sincronizado con la transacción real resuelta.
          this.txid = real.hash;
          this.dateTime = toDateTimeLocal(real.timestamp);
          this.foundHash = real.hash;
          this.foundTimestamp = real.timestamp;
          this.dateEdited = false;
          if (resolvedFee !== undefined && !this.feeEdited && !this.isSwap) {
            this.fee = resolvedFee;
            feeRaw = resolvedFee;
          }
        } else {
          verified = undefined;
        }

        const changes = {
          amount: amountRaw,
          timestamp,
          fee: feeRaw,
          txid: newTxid,
        };
        if (!this.isSwap) {
          const incoming = this.type === 'received';
          changes.incoming = incoming;
          if (incoming) {
            const fromValue = String(this.from || '').trim();
            changes.from = (!fromValue || fromValue === this.$t('Stealth address')) ? 'stealth' : fromValue;
          } else {
            changes.to = String(this.to || '').trim();
          }
        }
        if (this.isMonero) {
          changes.verified = verified;
          changes.timestampSynced = true;
        }

        const newId = updateTransaction(this.cryptoId, this.originalTxId, changes);
        this.$router.replace({
          name: 'crypto.history.transaction',
          params: { cryptoId: this.cryptoId, txid: newId },
        });
      } catch (err) {
        console.error(err);
        if (err.code === 'INVALID_AMOUNT') {
          this.errors.amount = this.$t('Invalid amount');
        } else if (err.code === 'NEGATIVE_BALANCE') {
          this.errors.amount = this.$t('The amount exceeds your available balance');
        } else if (err.code === 'DUPLICATE_TXID') {
          this.errors.txid = this.$t('Transaction ID already exists');
        } else if (err.code === 'INVALID_TXID') {
          this.errors.txid = this.$t('Invalid transaction ID');
        } else if (err.code === 'NOT_FOUND') {
          this.errors.txid = this.$t('Transaction not found');
        } else {
          this.errors.txid = this.$t('Something went wrong');
        }
      } finally {
        this.isSaving = false;
      }
    },
    cancel() {
      this.$router.replace({
        name: 'crypto.history.transaction',
        params: { cryptoId: this.cryptoId, txid: this.originalTxId || this.txidParam },
      });
    },
  },
};
</script>

<template>
  <MainLayout
    :title="$t('Edit transaction')"
    :onBack="cancel"
  >
    <CsFormGroup class="cs-tx-edit__content">
      <CsFormSelect
        v-if="!isSwap"
        v-model="type"
        :options="typeOptions"
        :label="$t('Type')"
      />

      <CsFormElement
        :label="$t('Amount')"
        :error="errors.amount"
      >
        <input
          v-model="amount"
          class="cs-tx-edit__input"
          type="text"
          inputmode="decimal"
          autocorrect="off"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          dir="ltr"
          lang="en"
          @input="errors.amount = undefined"
        >
        <template #extra>
          <div class="cs-tx-edit__symbol">
            {{ crypto?.symbol }}
          </div>
        </template>
      </CsFormElement>

      <CsFormElement
        :label="$t('Date and time')"
        :error="errors.date"
      >
        <input
          v-model="dateTime"
          class="cs-tx-edit__input cs-tx-edit__datetime"
          type="datetime-local"
          step="60"
          dir="ltr"
          @input="onDateInput"
        >
      </CsFormElement>

      <CsFormElement
        v-if="!isSwap"
        :label="$t('Fee')"
        :error="errors.fee"
      >
        <input
          v-model="fee"
          class="cs-tx-edit__input"
          type="text"
          inputmode="decimal"
          autocorrect="off"
          autocapitalize="off"
          autocomplete="off"
          spellcheck="false"
          dir="ltr"
          lang="en"
          @input="onFeeInput"
        >
        <template #extra>
          <div class="cs-tx-edit__symbol">
            {{ crypto?.symbol }}
          </div>
        </template>
      </CsFormElement>

      <CsFormInput
        v-if="showFrom"
        v-model="from"
        :label="$t('From')"
      />
      <CsFormInput
        v-if="showTo"
        v-model="to"
        :label="$t('Recipient')"
      />

      <div class="cs-tx-edit__txid">
        <CsFormInput
          v-model="txid"
          :label="$t('Transaction ID')"
          :error="errors.txid"
          @update:modelValue="onTxidInput"
        />
        <CsButton
          v-if="isMonero"
          type="secondary"
          small
          :isLoading="isSearching"
          class="cs-tx-edit__search"
          @click="searchMoneroTx"
        >
          {{ $t('Search') }}
        </CsButton>
        <div
          v-if="isMonero && foundHash"
          class="cs-tx-edit__found"
        >
          {{ $t('Transaction found') }}
        </div>
      </div>
    </CsFormGroup>

    <CsButton
      type="primary"
      :isLoading="isSaving"
      @click="save"
    >
      {{ $t('Save') }}
    </CsButton>
    <CsButton
      type="primary-link"
      @click="cancel"
    >
      {{ $t('Cancel') }}
    </CsButton>
  </MainLayout>
</template>

<style lang="scss">
  .cs-tx-edit {
    &__content {
      flex-grow: 1;
    }

    &__input {
      @include ellipsis;
      width: 100%;
      min-width: 0;
      flex: 1 1 auto;
      padding: 0;
      border: none;
      background: transparent;
      color: var(--color-text);
      font-family: inherit;
      font-size: inherit;
      font-weight: inherit;
      letter-spacing: inherit;
      line-height: inherit;
    }

    &__datetime {
      min-height: 1.5rem;
    }

    &__symbol {
      @include text-md;
      white-space: nowrap;
    }

    &__txid {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-xs);
    }

    &__search {
      width: 100%;
    }

    &__found {
      @include text-sm;
      color: var(--color-primary);
    }
  }
</style>
