import { z } from 'zod';
import type {
  AccountRecord,
  ApiResult,
  AppEventPayload,
  AppSettingsSnapshot,
  AuthFlowSnapshot,
  BulkJobSnapshot,
  ChatRecord,
  ChatTargetRef,
  ContactRecord,
  CredentialStatus,
  DashboardCounts,
  JoinPreviewResult,
  SyncProgressState,
  ThemeMode,
} from './types';

export const IPC_CHANNELS = {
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
} as const;

export const accountIdSchema = z
  .string()
  .trim()
  .min(1, 'Account ID is required')
  .max(128, 'Account ID is too long')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid account ID format');

export const saveCredentialsSchema = z.object({
  apiId: z
    .string()
    .trim()
    .regex(/^\d{4,12}$/, 'API ID must be a 4 to 12 digit positive integer')
    .transform((v) => Number.parseInt(v, 10))
    .refine((v) => Number.isSafeInteger(v) && v > 0, 'API ID must be a valid positive number'),
  apiHash: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{32}$/, 'API Hash must be a 32-character hexadecimal string')
    .transform((v) => v.toLowerCase()),
});

export const phoneNumberSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .transform((raw) => raw.replace(/[\s\-()]/g, ''))
    .refine((v) => /^\+[1-9]\d{6,14}$/.test(v), 'Enter phone number in international format, e.g. +8801712345678'),
});

export const authCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'Verification code must contain 4 to 8 digits'),
});

export const passwordSchema = z.object({
  password: z
    .string()
    .min(1, '2FA password is required')
    .max(512, 'Password is too long'),
});

export const emailAddressSchema = z.object({
  emailAddress: z.string().trim().email('Enter a valid email address').max(254),
});

export const emailCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Enter the email verification code')
    .max(16, 'Code is too long')
    .regex(/^[a-zA-Z0-9]+$/, 'Email code may contain only letters and numbers'),
});

export const selectAccountSchema = z.object({
  accountId: accountIdSchema,
});

export const logoutAccountSchema = z.object({
  accountId: accountIdSchema,
  confirmed: z.literal(true),
});

export const dashboardScopeSchema = z.object({
  scope: z.enum(['selected', 'all']),
  accountId: accountIdSchema.nullable(),
});

export const listChatsSchema = z.object({
  accountId: accountIdSchema.nullable(),
  scope: z.enum(['selected', 'all']),
  category: z.enum(['channels', 'groups']),
  dedupe: z.boolean().optional(),
});

export const listContactsSchema = z.object({
  accountId: accountIdSchema.nullable(),
  scope: z.enum(['selected', 'all']),
});

export const setThemeSchema = z.object({
  theme: z.enum(['light', 'dark']),
});

export const deleteAllDataSchema = z.object({
  confirmationText: z.literal('DELETE ALL LOCAL DATA'),
});

export const chatTargetSchema = z.object({
  accountId: accountIdSchema,
  telegramId: z.string().trim().regex(/^-?\d{1,30}$/, 'Invalid chat ID'),
  title: z.string().max(256),
});

export const resolveJoinTargetSchema = z.object({
  target: z.string().trim().min(3, 'Enter a @username or Telegram invite link').max(300),
  accountId: accountIdSchema.optional(),
});

export const startBulkJoinSchema = z.object({
  target: z.string().trim().min(3, 'Enter a @username or Telegram invite link').max(300),
  accountIds: z.array(accountIdSchema).min(1, 'Select at least one account').max(100),
  delaySeconds: z.number().int().min(3).max(60),
});

export const startBulkLeaveSchema = z.object({
  targets: z.array(chatTargetSchema).min(1, 'Select at least one chat to leave').max(500),
  delaySeconds: z.number().int().min(1).max(30),
});

export const startBulkArchiveSchema = z.object({
  targets: z.array(chatTargetSchema).min(1, 'Select at least one chat').max(500),
  archived: z.boolean(),
});

export const startBulkMuteSchema = z.object({
  targets: z.array(chatTargetSchema).min(1, 'Select at least one chat').max(500),
  muted: z.boolean(),
});

export const startBulkEditProfileSchema = z
  .object({
    accountIds: z.array(accountIdSchema).min(1, 'Select at least one account').max(100),
    firstName: z.string().trim().max(64).optional(),
    lastName: z.string().trim().max(64).optional(),
    bio: z.string().trim().max(140).optional(),
    delaySeconds: z.number().int().min(2).max(60),
  })
  .refine(
    (data) =>
      (data.firstName !== undefined && data.firstName.length > 0) ||
      data.lastName !== undefined ||
      data.bio !== undefined,
    { message: 'Enter at least one field to update (first name, last name, or bio).' },
  );

export const updateAccountMetaSchema = z.object({
  accountId: accountIdSchema,
  label: z.string().trim().max(40).nullable(),
  notes: z.string().trim().max(500).nullable(),
});

export const bulkAccountsSchema = z.object({
  accountIds: z.array(accountIdSchema).min(1, 'Select at least one account').max(100),
});

export const exportCsvSchema = z.object({
  defaultFilename: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[a-zA-Z0-9._-]+\.csv$/, 'Filename must end with .csv'),
  content: z.string().max(15_000_000),
});

export interface AppBootstrapState {
  settings: AppSettingsSnapshot;
  accounts: AccountRecord[];
  authFlow: AuthFlowSnapshot | null;
  syncProgressByAccount: Record<string, SyncProgressState>;
  bulkJob: BulkJobSnapshot | null;
}

export interface TelegramManagerApi {
  getAppState(): Promise<ApiResult<AppBootstrapState>>;
  saveCredentials(input: { apiId: string; apiHash: string }): Promise<ApiResult<CredentialStatus>>;
  clearCredentials(): Promise<ApiResult<CredentialStatus>>;
  startAddAccount(): Promise<ApiResult<AuthFlowSnapshot>>;
  submitPhoneNumber(input: { phoneNumber: string }): Promise<ApiResult<AuthFlowSnapshot>>;
  requestQrLogin(): Promise<ApiResult<AuthFlowSnapshot>>;
  submitAuthCode(input: { code: string }): Promise<ApiResult<AuthFlowSnapshot>>;
  resendAuthCode(): Promise<ApiResult<AuthFlowSnapshot>>;
  submitPassword(input: { password: string }): Promise<ApiResult<AuthFlowSnapshot>>;
  submitEmailAddress(input: { emailAddress: string }): Promise<ApiResult<AuthFlowSnapshot>>;
  submitEmailCode(input: { code: string }): Promise<ApiResult<AuthFlowSnapshot>>;
  cancelPendingLogin(): Promise<ApiResult<null>>;
  listAccounts(): Promise<ApiResult<AccountRecord[]>>;
  selectAccount(input: { accountId: string }): Promise<ApiResult<AppSettingsSnapshot>>;
  logoutAccount(input: { accountId: string; confirmed: true }): Promise<ApiResult<null>>;
  reconnectAccount(input: { accountId: string }): Promise<ApiResult<AccountRecord>>;
  syncAccount(input: { accountId: string }): Promise<ApiResult<SyncProgressState>>;
  syncAllAccounts(): Promise<ApiResult<SyncProgressState[]>>;
  getDashboardCounts(input: { scope: 'selected' | 'all'; accountId: string | null }): Promise<ApiResult<DashboardCounts>>;
  listChats(input: { accountId: string | null; scope: 'selected' | 'all'; category: 'channels' | 'groups'; dedupe?: boolean }): Promise<ApiResult<ChatRecord[]>>;
  listContacts(input: { accountId: string | null; scope: 'selected' | 'all' }): Promise<ApiResult<ContactRecord[]>>;
  setTheme(input: { theme: ThemeMode }): Promise<ApiResult<AppSettingsSnapshot>>;
  openDataFolder(): Promise<ApiResult<null>>;
  deleteAllLocalData(input: { confirmationText: 'DELETE ALL LOCAL DATA' }): Promise<ApiResult<AppBootstrapState>>;
  resolveJoinTarget(input: { target: string; accountId?: string }): Promise<ApiResult<JoinPreviewResult>>;
  startBulkJoin(input: { target: string; accountIds: string[]; delaySeconds: number }): Promise<ApiResult<BulkJobSnapshot>>;
  startBulkLeave(input: { targets: ChatTargetRef[]; delaySeconds: number }): Promise<ApiResult<BulkJobSnapshot>>;
  startBulkArchive(input: { targets: ChatTargetRef[]; archived: boolean }): Promise<ApiResult<BulkJobSnapshot>>;
  startBulkMute(input: { targets: ChatTargetRef[]; muted: boolean }): Promise<ApiResult<BulkJobSnapshot>>;
  startBulkEditProfile(input: { accountIds: string[]; firstName?: string; lastName?: string; bio?: string; delaySeconds: number }): Promise<ApiResult<BulkJobSnapshot>>;
  cancelBulkJob(): Promise<ApiResult<null>>;
  updateAccountMeta(input: { accountId: string; label: string | null; notes: string | null }): Promise<ApiResult<AccountRecord>>;
  bulkSyncAccounts(input: { accountIds: string[] }): Promise<ApiResult<SyncProgressState[]>>;
  bulkReconnectAccounts(input: { accountIds: string[] }): Promise<ApiResult<AccountRecord[]>>;
  exportCsv(input: { defaultFilename: string; content: string }): Promise<ApiResult<{ saved: boolean; fileName: string | null }>>;
  onEvent(listener: (event: AppEventPayload) => void): () => void;
}
