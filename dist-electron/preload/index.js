"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
// Sandboxed Electron preload scripts cannot require() local modules or npm packages (like zod).
// Keep channel literals duplicated here and type-checked against src/shared/ipc.ts.
const IPC_CHANNELS = {
    getAppState: 'tam:get-app-state',
    saveCredentials: 'tam:save-credentials',
    clearCredentials: 'tam:clear-credentials',
    startAddAccount: 'tam:start-add-account',
    submitPhoneNumber: 'tam:submit-phone-number',
    requestQrLogin: 'tam:request-qr-login',
    submitAuthCode: 'tam:submit-auth-code',
    resendAuthCode: 'tam:resend-auth-code',
    submitPassword: 'tam:submit-password',
    submitEmailAddress: 'tam:submit-email-address',
    submitEmailCode: 'tam:submit-email-code',
    cancelPendingLogin: 'tam:cancel-pending-login',
    listAccounts: 'tam:list-accounts',
    selectAccount: 'tam:select-account',
    logoutAccount: 'tam:logout-account',
    reconnectAccount: 'tam:reconnect-account',
    syncAccount: 'tam:sync-account',
    syncAllAccounts: 'tam:sync-all-accounts',
    getDashboardCounts: 'tam:get-dashboard-counts',
    listChats: 'tam:list-chats',
    listContacts: 'tam:list-contacts',
    setTheme: 'tam:set-theme',
    openDataFolder: 'tam:open-data-folder',
    deleteAllLocalData: 'tam:delete-all-local-data',
    eventPush: 'tam:event',
};
const api = {
    getAppState: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.getAppState),
    saveCredentials: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.saveCredentials, input),
    clearCredentials: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.clearCredentials),
    startAddAccount: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.startAddAccount),
    submitPhoneNumber: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.submitPhoneNumber, input),
    requestQrLogin: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.requestQrLogin),
    submitAuthCode: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.submitAuthCode, input),
    resendAuthCode: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.resendAuthCode),
    submitPassword: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.submitPassword, input),
    submitEmailAddress: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.submitEmailAddress, input),
    submitEmailCode: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.submitEmailCode, input),
    cancelPendingLogin: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.cancelPendingLogin),
    listAccounts: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.listAccounts),
    selectAccount: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.selectAccount, input),
    logoutAccount: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.logoutAccount, input),
    reconnectAccount: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.reconnectAccount, input),
    syncAccount: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.syncAccount, input),
    syncAllAccounts: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.syncAllAccounts),
    getDashboardCounts: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.getDashboardCounts, input),
    listChats: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.listChats, input),
    listContacts: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.listContacts, input),
    setTheme: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.setTheme, input),
    openDataFolder: () => electron_1.ipcRenderer.invoke(IPC_CHANNELS.openDataFolder),
    deleteAllLocalData: (input) => electron_1.ipcRenderer.invoke(IPC_CHANNELS.deleteAllLocalData, input),
    onEvent: (listener) => {
        const wrapped = (_event, payload) => {
            listener(payload);
        };
        electron_1.ipcRenderer.on(IPC_CHANNELS.eventPush, wrapped);
        return () => {
            electron_1.ipcRenderer.removeListener(IPC_CHANNELS.eventPush, wrapped);
        };
    },
};
electron_1.contextBridge.exposeInMainWorld('telegramManager', api);
//# sourceMappingURL=index.js.map