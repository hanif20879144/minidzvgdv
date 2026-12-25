"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAllDataSchema = exports.setThemeSchema = exports.listContactsSchema = exports.listChatsSchema = exports.dashboardScopeSchema = exports.logoutAccountSchema = exports.selectAccountSchema = exports.emailCodeSchema = exports.emailAddressSchema = exports.passwordSchema = exports.authCodeSchema = exports.phoneNumberSchema = exports.saveCredentialsSchema = exports.accountIdSchema = exports.IPC_CHANNELS = void 0;
const zod_1 = require("zod");
exports.IPC_CHANNELS = {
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
exports.accountIdSchema = zod_1.z
    .string()
    .trim()
    .min(1, 'Account ID is required')
    .max(128, 'Account ID is too long')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid account ID format');
exports.saveCredentialsSchema = zod_1.z.object({
    apiId: zod_1.z
        .string()
        .trim()
        .regex(/^\d{4,12}$/, 'API ID must be a 4 to 12 digit positive integer')
        .transform((v) => Number.parseInt(v, 10))
        .refine((v) => Number.isSafeInteger(v) && v > 0, 'API ID must be a valid positive number'),
    apiHash: zod_1.z
        .string()
        .trim()
        .regex(/^[a-fA-F0-9]{32}$/, 'API Hash must be a 32-character hexadecimal string')
        .transform((v) => v.toLowerCase()),
});
exports.phoneNumberSchema = zod_1.z.object({
    phoneNumber: zod_1.z
        .string()
        .trim()
        .transform((raw) => raw.replace(/[\s\-()]/g, ''))
        .refine((v) => /^\+[1-9]\d{6,14}$/.test(v), 'Enter phone number in international format, e.g. +8801712345678'),
});
exports.authCodeSchema = zod_1.z.object({
    code: zod_1.z
        .string()
        .trim()
        .regex(/^\d{4,8}$/, 'Verification code must contain 4 to 8 digits'),
});
exports.passwordSchema = zod_1.z.object({
    password: zod_1.z
        .string()
        .min(1, '2FA password is required')
        .max(512, 'Password is too long'),
});
exports.emailAddressSchema = zod_1.z.object({
    emailAddress: zod_1.z.string().trim().email('Enter a valid email address').max(254),
});
exports.emailCodeSchema = zod_1.z.object({
    code: zod_1.z
        .string()
        .trim()
        .min(4, 'Enter the email verification code')
        .max(16, 'Code is too long')
        .regex(/^[a-zA-Z0-9]+$/, 'Email code may contain only letters and numbers'),
});
exports.selectAccountSchema = zod_1.z.object({
    accountId: exports.accountIdSchema,
});
exports.logoutAccountSchema = zod_1.z.object({
    accountId: exports.accountIdSchema,
    confirmed: zod_1.z.literal(true),
});
exports.dashboardScopeSchema = zod_1.z.object({
    scope: zod_1.z.enum(['selected', 'all']),
    accountId: exports.accountIdSchema.nullable(),
});
exports.listChatsSchema = zod_1.z.object({
    accountId: exports.accountIdSchema.nullable(),
    scope: zod_1.z.enum(['selected', 'all']),
    category: zod_1.z.enum(['channels', 'groups']),
});
exports.listContactsSchema = zod_1.z.object({
    accountId: exports.accountIdSchema.nullable(),
    scope: zod_1.z.enum(['selected', 'all']),
});
exports.setThemeSchema = zod_1.z.object({
    theme: zod_1.z.enum(['light', 'dark']),
});
exports.deleteAllDataSchema = zod_1.z.object({
    confirmationText: zod_1.z.literal('DELETE ALL LOCAL DATA'),
});
//# sourceMappingURL=ipc.js.map