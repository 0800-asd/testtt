<script>
import CsListItem from '../../../components/CsListItem.vue';
import CsListItems from '../../../components/CsListItems.vue';

import DeleteIcon from '../../../assets/svg/delete.svg';
import ExportIcon from '../../../assets/svg/export.svg';

export default {
  components: {
    CsListItems,
    CsListItem,
    ExportIcon,
    DeleteIcon,
  },
  emits: ['remove'],
};
</script>

<template>
  <CsListItems class="&">
    <CsListItem
      :title="$t('Export private keys')"
      @click="$router.push({ name: 'crypto.export', params: { cryptoId: $wallet.crypto._id }})"
    >
      <template #before>
        <ExportIcon />
      </template>
    </CsListItem>

    <CsListItem
      :title="$t('Remove')"
      type="danger"
      :arrow="false"
      @click="$emit('remove')"
    >
      <template #before>
        <DeleteIcon />
      </template>
    </CsListItem>
  </CsListItems>
</template>

<style lang="scss">
  .#{ $filename } {
    @include breakpoint(lg) {
      display: none;
    }
  }
</style>
