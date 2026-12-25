import { z } from 'zod';
import type {
  AccountRecord,
  ApiResult,
  AppEventPayload,
  AppSettingsSnapshot,
  AuthFlowSnapshot,
  ChatRecord,
  ContactRecord,
  CredentialStatus,
  DashboardCounts,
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

export interface AppBootstrapState {
  settings: AppSettingsSnapshot;
  accounts: AccountRecord[];
  authFlow: AuthFlowSnapshot | null;
  syncProgressByAccount: Record<string, SyncProgressState>;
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
  listChats(input: { accountId: string | null; scope: 'selected' | 'all'; category: 'channels' | 'groups' }): Promise<ApiResult<ChatRecord[]>>;
  listContacts(input: { accountId: string | null; scope: 'selected' | 'all' }): Promise<ApiResult<ContactRecord[]>>;
  setTheme(input: { theme: ThemeMode }): Promise<ApiResult<AppSettingsSnapshot>>;
  openDataFolder(): Promise<ApiResult<null>>;
  deleteAllLocalData(input: { confirmationText: 'DELETE ALL LOCAL DATA' }): Promise<ApiResult<AppBootstrapState>>;
  onEvent(listener: (event: AppEventPayload) => void): () => void;
}
