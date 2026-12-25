"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportCsvSchema = exports.bulkAccountsSchema = exports.updateAccountMetaSchema = exports.startBulkEditProfileSchema = exports.startBulkMuteSchema = exports.startBulkArchiveSchema = exports.startBulkLeaveSchema = exports.startBulkJoinSchema = exports.resolveJoinTargetSchema = exports.chatTargetSchema = exports.deleteAllDataSchema = exports.setThemeSchema = exports.listContactsSchema = exports.listChatsSchema = exports.dashboardScopeSchema = exports.logoutAccountSchema = exports.selectAccountSchema = exports.emailCodeSchema = exports.emailAddressSchema = exports.passwordSchema = exports.authCodeSchema = exports.phoneNumberSchema = exports.saveCredentialsSchema = exports.accountIdSchema = exports.IPC_CHANNELS = void 0;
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
    resolveJoinTarget: 'tam:resolve-join-target',
    startBulkJoin: 'tam:start-bulk-join',
    startBulkLeave: 'tam:start-bulk-leave',
    startBulkArchive: 'tam:start-bulk-archive',
    startBulkMute: 'tam:start-bulk-mute',
    startBulkEditProfile: 'tam:start-bulk-edit-profile',
    cancelBulkJob: 'tam:cancel-bulk-job',
    updateAccountMeta: 'tam:update-account-meta',
    bulkSyncAccounts: 'tam:bulk-sync-accounts',
    bulkReconnectAccounts: 'tam:bulk-reconnect-accounts',
    exportCsv: 'tam:export-csv',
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
    dedupe: zod_1.z.boolean().optional(),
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
exports.chatTargetSchema = zod_1.z.object({
    accountId: exports.accountIdSchema,
    telegramId: zod_1.z.string().trim().regex(/^-?\d{1,30}$/, 'Invalid chat ID'),
    title: zod_1.z.string().max(256),
});
exports.resolveJoinTargetSchema = zod_1.z.object({
    target: zod_1.z.string().trim().min(3, 'Enter a @username or Telegram invite link').max(300),
    accountId: exports.accountIdSchema.optional(),
});
exports.startBulkJoinSchema = zod_1.z.object({
    target: zod_1.z.string().trim().min(3, 'Enter a @username or Telegram invite link').max(300),
    accountIds: zod_1.z.array(exports.accountIdSchema).min(1, 'Select at least one account').max(100),
    delaySeconds: zod_1.z.number().int().min(3).max(60),
});
exports.startBulkLeaveSchema = zod_1.z.object({
    targets: zod_1.z.array(exports.chatTargetSchema).min(1, 'Select at least one chat to leave').max(500),
    delaySeconds: zod_1.z.number().int().min(1).max(30),
});
exports.startBulkArchiveSchema = zod_1.z.object({
    targets: zod_1.z.array(exports.chatTargetSchema).min(1, 'Select at least one chat').max(500),
    archived: zod_1.z.boolean(),
});
exports.startBulkMuteSchema = zod_1.z.object({
    targets: zod_1.z.array(exports.chatTargetSchema).min(1, 'Select at least one chat').max(500),
    muted: zod_1.z.boolean(),
});
exports.startBulkEditProfileSchema = zod_1.z
    .object({
    accountIds: zod_1.z.array(exports.accountIdSchema).min(1, 'Select at least one account').max(100),
    firstName: zod_1.z.string().trim().max(64).optional(),
    lastName: zod_1.z.string().trim().max(64).optional(),
    bio: zod_1.z.string().trim().max(140).optional(),
    delaySeconds: zod_1.z.number().int().min(2).max(60),
})
    .refine((data) => (data.firstName !== undefined && data.firstName.length > 0) ||
    data.lastName !== undefined ||
    data.bio !== undefined, { message: 'Enter at least one field to update (first name, last name, or bio).' });
exports.updateAccountMetaSchema = zod_1.z.object({
    accountId: exports.accountIdSchema,
    label: zod_1.z.string().trim().max(40).nullable(),
    notes: zod_1.z.string().trim().max(500).nullable(),
});
exports.bulkAccountsSchema = zod_1.z.object({
    accountIds: zod_1.z.array(exports.accountIdSchema).min(1, 'Select at least one account').max(100),
});
exports.exportCsvSchema = zod_1.z.object({
    defaultFilename: zod_1.z
        .string()
        .trim()
        .min(1)
        .max(100)
        .regex(/^[a-zA-Z0-9._-]+\.csv$/, 'Filename must end with .csv'),
    content: zod_1.z.string().max(15_000_000),
});
//# sourceMappingURL=ipc.js.map