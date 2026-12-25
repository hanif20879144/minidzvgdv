export type ThemeMode = 'light' | 'dark';

export type ChatKind = 'channel' | 'supergroup' | 'basic_group';

export type MemberRole = 'owner' | 'admin' | 'member';

export type AccountStatus =
  | 'connecting'
  | 'ready'
  | 'syncing'
  | 'offline'
  | 'login_required'
  | 'logging_out'
  | 'error';

export type ConnectionStateLabel =
  | 'waiting_for_network'
  | 'connecting_to_proxy'
  | 'connecting'
  | 'updating'
  | 'ready';

export type AuthorizationStateName =
  | 'authorizationStateWaitTdlibParameters'
  | 'authorizationStateWaitPhoneNumber'
  | 'authorizationStateWaitPremiumPurchase'
  | 'authorizationStateWaitEmailAddress'
  | 'authorizationStateWaitEmailCode'
  | 'authorizationStateWaitCode'
  | 'authorizationStateWaitOtherDeviceConfirmation'
  | 'authorizationStateWaitRegistration'
  | 'authorizationStateWaitPassword'
  | 'authorizationStateReady'
  | 'authorizationStateLoggingOut'
  | 'authorizationStateClosing'
  | 'authorizationStateClosed';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; errorCode: string; message: string };

export interface CredentialStatus {
  configured: boolean;
  encryptionAvailable: boolean;
  apiIdMasked: string | null;
  updatedAt: string | null;
  reason?: string;
}

export interface AccountRecord {
  id: string;
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string | null;
  phoneNumber: string | null;
  photoLocalPath: string | null;
  photoUrl: string | null;
  status: AccountStatus;
  connectionState: ConnectionStateLabel;
  lastSyncedAt: string | null;
  lastError: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ChatRecord {
  accountId: string;
  telegramId: string;
  kind: ChatKind;
  title: string;
  username: string | null;
  memberCount: number | null;
  role: MemberRole;
  isArchived: boolean;
  photoUrl: string | null;
  upgradedFromBasicGroupId: string | null;
  updatedAt: string;
}

export interface ContactRecord {
  accountId: string;
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string | null;
  phoneNumber: string | null;
  isDeleted: boolean;
  isMutualContact: boolean;
  photoUrl: string | null;
  updatedAt: string;
}

export interface DashboardCounts {
  accounts: number;
  channels: number;
  groups: number;
  supergroups: number;
  basicGroups: number;
  contacts: number;
}

export interface SyncProgressState {
  accountId: string;
  phase: 'idle' | 'loading_chats' | 'loading_contacts' | 'loading_member_counts' | 'rate_limited' | 'error' | 'done';
  message: string;
  processed: number;
  total: number | null;
  retryAfterSeconds: number | null;
  isOffline: boolean;
  lastSyncedAt: string | null;
}

export interface AuthFlowSnapshot {
  pendingAccountId: string;
  state: AuthorizationStateName;
  isUnknownState: boolean;
  summary: string;
  busy: boolean;
  error: string | null;
  retryAfterSeconds: number | null;
  qrLink: string | null;
  phoneNumberMasked: string | null;
  codeTimeoutSeconds: number | null;
  canResendCode: boolean;
  codeTypeLabel: string | null;
  passwordHint: string | null;
  hasRecoveryEmail: boolean;
  recoveryEmailPattern: string | null;
  emailPattern: string | null;
  emailCodeLength: number | null;
  allowAppleId: boolean;
  allowGoogleId: boolean;
  storeProductId: string | null;
  supportEmailAddress: string | null;
  registrationTermsText: string | null;
  canCancel: boolean;
}

export interface AppSettingsSnapshot {
  theme: ThemeMode;
  credentials: CredentialStatus;
  selectedAccountId: string | null;
  dataDirectoryName: string;
  isOnline: boolean;
  version: string;
  tdlibVersion: string;
}

export type AppEventPayload =
  | { type: 'auth-flow'; payload: AuthFlowSnapshot | null }
  | { type: 'accounts-updated'; payload: AccountRecord[] }
  | { type: 'sync-progress'; payload: SyncProgressState }
  | { type: 'data-updated'; payload: { accountId: string } }
  | { type: 'settings-updated'; payload: AppSettingsSnapshot };
