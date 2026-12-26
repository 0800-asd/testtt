<script>
import CsTransactionStatus from '../../components/CsTransactionStatus.vue';

export default {
  components: {
    CsTransactionStatus,
  },
  methods: {
    done() {
      this.$router.replace({
        name: 'crypto',
        params: { cryptoId: this.$route.params.cryptoId },
      });
    },
  },
};
</script>

<template>
  <CsTransactionStatus :onDone="done" />
</template>
