import { createRouter, createWebHashHistory } from 'vue-router';

import AppLayout from './layouts/AppLayout.vue';
import HomeView from './views/HomeView.vue';
import CryptoDetailView from './views/Crypto/CryptoDetailView.vue';
import AddCryptoView from './views/Crypto/AddCryptoView.vue';
import SendAddressView from './views/Crypto/SendAddressView.vue';
import SendFeeView from './views/Crypto/SendFeeView.vue';
import SendAmountView from './views/Crypto/SendAmountView.vue';
import SendConfirmView from './views/Crypto/SendConfirmView.vue';
import SendStatusView from './views/Crypto/SendStatusView.vue';
import ReceiveView from './views/Crypto/ReceiveView.vue';
import ReceiveAcceptView from './views/Crypto/ReceiveAcceptView.vue';
import HistoryView from './views/Crypto/HistoryView.vue';
import TransactionView from './views/Crypto/TransactionView.vue';
import TransactionEditView from './views/Crypto/TransactionEditView.vue';
import ExportView from './views/Crypto/ExportView.vue';
import SwapView from './views/Crypto/SwapView.vue';
import SettingsView from './views/Settings/SettingsView.vue';
import SettingsAccountView from './views/Settings/SettingsAccountView.vue';
import SettingsAccountRemoveView from './views/Settings/SettingsAccountRemoveView.vue';
import SettingsPinView from './views/Settings/SettingsPinView.vue';
import SettingsHardwareView from './views/Settings/SettingsHardwareView.vue';
import SettingsTorView from './views/Settings/SettingsTorView.vue';
import SettingsWalletConnectView from './views/Settings/SettingsWalletConnectView.vue';
import { getCrypto, getHolding, state } from './lib/store.js';

const CRYPTO_ID = ':cryptoId([A-Za-z0-9-_:]+@[a-z0-9-]+)';

const routes = [
  {
    path: '/',
    component: AppLayout,
    children: [
      {
        path: '',
        name: 'home',
        component: HomeView,
      },
      {
        path: 'settings',
        name: 'settings',
        component: SettingsView,
      },
      {
        path: 'settings/account',
        name: 'settings.account',
        component: SettingsAccountView,
      },
      {
        path: 'settings/account/remove',
        name: 'settings.account.remove',
        component: SettingsAccountRemoveView,
      },
      {
        path: 'settings/pin',
        name: 'settings.pin',
        component: SettingsPinView,
      },
      {
        path: 'settings/hardware',
        name: 'settings.hardware',
        component: SettingsHardwareView,
      },
      {
        path: 'settings/tor',
        name: 'settings.tor',
        component: SettingsTorView,
      },
      {
        path: 'settings/walletconnect',
        name: 'settings.walletconnect',
        component: SettingsWalletConnectView,
      },
      {
        path: 'add',
        name: 'crypto.add',
        component: AddCryptoView,
      },
      {
        path: CRYPTO_ID,
        name: 'crypto',
        component: CryptoDetailView,
        meta: { crypto: true },
      },
      {
        path: `${CRYPTO_ID}/send`,
        name: 'crypto.send',
        component: SendAddressView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/send/fee`,
        name: 'crypto.send.fee',
        component: SendFeeView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/send/amount`,
        name: 'crypto.send.amount',
        component: SendAmountView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/send/confirm`,
        name: 'crypto.send.confirm',
        component: SendConfirmView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/send/status`,
        name: 'crypto.send.status',
        component: SendStatusView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/receive`,
        name: 'crypto.receive',
        component: ReceiveView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/receive/accept`,
        name: 'crypto.receive.accept',
        component: ReceiveAcceptView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/history`,
        name: 'crypto.history',
        component: HistoryView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/history/:txid`,
        name: 'crypto.history.transaction',
        component: TransactionView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/history/:txid/edit`,
        name: 'crypto.history.edit',
        component: TransactionEditView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/export`,
        name: 'crypto.export',
        component: ExportView,
        meta: { requiresWallet: true },
      },
      {
        path: `${CRYPTO_ID}/swap`,
        name: 'crypto.swap',
        component: SwapView,
        meta: { requiresWallet: true },
      },
      {
        path: ':pathMatch(.*)*',
        redirect: { name: 'home' },
      },
    ],
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

router.up = async () => {
  const parent = router.currentRoute.value.path.replace(/(\/[^/]*)$/, '') || '/';
  await router.replace(parent);
};

router.beforeEach((to, from) => {
  const cryptoId = to.params.cryptoId;
  if (cryptoId) {
    state.currentCryptoId = cryptoId;
  }
  if (to.meta.crypto) {
    const crypto = getCrypto(cryptoId);
    if (!crypto) return { name: 'home', replace: true };
    if (!getHolding(cryptoId)) {
      return { name: 'crypto.add', replace: true };
    }
  }
  if (to.meta.requiresWallet) {
    const crypto = getCrypto(cryptoId);
    if (!crypto || !getHolding(cryptoId)) {
      return { name: 'home', replace: true };
    }
  }
  const toDepth = to.path.split('/').filter(Boolean).length;
  const fromDepth = from.path.split('/').filter(Boolean).length;
  if (toDepth !== fromDepth) {
    to.meta.transition = toDepth > fromDepth ? 'slide-left' : 'slide-right';
  }
  if (to.name === from.name) {
    to.meta.ts = Date.now();
  }
});

export default router;
