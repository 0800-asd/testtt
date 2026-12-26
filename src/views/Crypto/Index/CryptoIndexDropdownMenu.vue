<script>
import CsDropdownMenu from '../../../components/CsDropdownMenu.vue';
import CsListItem from '../../../components/CsListItem.vue';
import CsListItems from '../../../components/CsListItems.vue';
import CsNavbarButton from '../../../components/CsNavbarButton.vue';

import DeleteIcon from '../../../assets/svg/delete.svg';
import ExportIcon from '../../../assets/svg/export.svg';
import KebabIcon from '../../../assets/svg/kebab.svg';

export default {
  components: {
    CsNavbarButton,
    CsDropdownMenu,
    CsListItems,
    CsListItem,
    KebabIcon,
    ExportIcon,
    DeleteIcon,
  },
  emits: ['remove'],
};
</script>

<template>
  <CsDropdownMenu class="&">
    <template #button>
      <CsNavbarButton
        :title="$t('Menu')"
        :aria-label="$t('Menu')"
      >
        <KebabIcon />
      </CsNavbarButton>
    </template>
    <template #content>
      <CsListItems class="&__list">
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
  </CsDropdownMenu>
</template>

<style lang="scss">
  .#{ $filename } {
    display: none;
    @include breakpoint(lg) {
      display: block;
    }

    &__list {
      padding: var(--spacing-xl);
    }
  }
</style>
