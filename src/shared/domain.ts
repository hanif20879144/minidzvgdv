import type {
  AuthorizationState as TdAuthorizationState,
  ChatMemberStatus as TdChatMemberStatus,
  ConnectionState as TdConnectionState,
  basicGroup as TdBasicGroup,
  chat as TdChat,
  supergroup as TdSupergroup,
  usernames as TdUsernames,
} from 'tdlib-types';
import type {
  AuthorizationStateName,
  ChatKind,
  ChatRecord,
  ConnectionStateLabel,
  ContactRecord,
  DashboardCounts,
  MemberRole,
} from './types';

export function extractPrimaryUsername(usernames?: TdUsernames | null): string | null {
  if (!usernames) {
    return null;
  }
  const first = usernames.active_usernames.find((item) => item.trim().length > 0);
  return first ? first.trim() : null;
}

export function classifyChatMemberRole(status?: TdChatMemberStatus | null): MemberRole | null {
  if (!status) {
    return null;
  }
  switch (status._) {
    case 'chatMemberStatusCreator':
      return 'owner';
    case 'chatMemberStatusAdministrator':
      return 'admin';
    case 'chatMemberStatusMember':
      return 'member';
    case 'chatMemberStatusRestricted':
      return status.is_member ? 'member' : null;
    case 'chatMemberStatusLeft':
    case 'chatMemberStatusBanned':
      return null;
    default: {
      const _exhaustive: never = status;
      void _exhaustive;
      return null;
    }
  }
}

export interface ChatClassificationInput {
  chat: TdChat;
  basicGroup?: TdBasicGroup;
  supergroup?: TdSupergroup;
}

export interface ChatClassificationResult {
  kind: ChatKind;
  role: MemberRole;
  username: string | null;
  memberCount: number | null;
  upgradedFromBasicGroupId: string | null;
}

/**
 * Classifies a TDLib chat into channel, supergroup, or basic_group.
 * Returns null if the chat is private/secret, upgraded from a basic group,
 * or if the current user is no longer owner/admin/member.
 */
export function classifyChat(input: ChatClassificationInput): ChatClassificationResult | null {
  const { chat, basicGroup, supergroup } = input;

  if (chat.type._ === 'chatTypeBasicGroup') {
    if (!basicGroup) {
      return null;
    }
    if (basicGroup.upgraded_to_supergroup_id > 0) {
      return null;
    }
    const role = classifyChatMemberRole(basicGroup.status);
    if (!role) {
      return null;
    }
    return {
      kind: 'basic_group',
      role,
      username: null,
      memberCount: basicGroup.member_count > 0 ? basicGroup.member_count : null,
      upgradedFromBasicGroupId: null,
    };
  }

  if (chat.type._ === 'chatTypeSupergroup') {
    if (!supergroup) {
      return null;
    }
    const role = classifyChatMemberRole(supergroup.status);
    if (!role) {
      return null;
    }
    const kind: ChatKind = chat.type.is_channel || supergroup.is_channel ? 'channel' : 'supergroup';
    return {
      kind,
      role,
      username: extractPrimaryUsername(supergroup.usernames),
      memberCount: supergroup.member_count > 0 ? supergroup.member_count : null,
      upgradedFromBasicGroupId: null,
    };
  }

  return null;
}

export function mapConnectionState(state?: TdConnectionState | null): ConnectionStateLabel {
  if (!state) {
    return 'connecting';
  }
  switch (state._) {
    case 'connectionStateWaitingForNetwork':
      return 'waiting_for_network';
    case 'connectionStateConnectingToProxy':
      return 'connecting_to_proxy';
    case 'connectionStateConnecting':
      return 'connecting';
    case 'connectionStateUpdating':
      return 'updating';
    case 'connectionStateReady':
      return 'ready';
    default: {
      const _exhaustive: never = state;
      void _exhaustive;
      return 'connecting';
    }
  }
}

export interface AuthStateDescriptor {
  state: AuthorizationStateName;
  isUnknownState: boolean;
  summary: string;
  canCancel: boolean;
}

export function describeAuthorizationState(state: TdAuthorizationState | { _: string }): AuthStateDescriptor {
  const known = state as TdAuthorizationState;
  switch (known._) {
    case 'authorizationStateWaitTdlibParameters':
      return {
        state: 'authorizationStateWaitTdlibParameters',
        isUnknownState: false,
        summary: 'Initializing encrypted TDLib session parameters.',
        canCancel: true,
      };
    case 'authorizationStateWaitPhoneNumber':
      return {
        state: 'authorizationStateWaitPhoneNumber',
        isUnknownState: false,
        summary: 'Enter your Telegram phone number or switch to QR code login.',
        canCancel: true,
      };
    case 'authorizationStateWaitPremiumPurchase':
      return {
        state: 'authorizationStateWaitPremiumPurchase',
        isUnknownState: false,
        summary: 'Telegram requires a Premium store purchase before login can continue on this number.',
        canCancel: true,
      };
    case 'authorizationStateWaitEmailAddress':
      return {
        state: 'authorizationStateWaitEmailAddress',
        isUnknownState: false,
        summary: 'Enter an email address to receive your Telegram login verification code.',
        canCancel: true,
      };
    case 'authorizationStateWaitEmailCode':
      return {
        state: 'authorizationStateWaitEmailCode',
        isUnknownState: false,
        summary: 'Enter the verification code sent to your email address.',
        canCancel: true,
      };
    case 'authorizationStateWaitCode':
      return {
        state: 'authorizationStateWaitCode',
        isUnknownState: false,
        summary: 'Enter the login code sent to your Telegram app or phone.',
        canCancel: true,
      };
    case 'authorizationStateWaitOtherDeviceConfirmation':
      return {
        state: 'authorizationStateWaitOtherDeviceConfirmation',
        isUnknownState: false,
        summary: 'Scan this QR code from Telegram on your phone (Settings → Devices → Link Desktop Device).',
        canCancel: true,
      };
    case 'authorizationStateWaitRegistration':
      return {
        state: 'authorizationStateWaitRegistration',
        isUnknownState: false,
        summary: 'This phone number is not registered with Telegram. New account registration is disabled in this app.',
        canCancel: true,
      };
    case 'authorizationStateWaitPassword':
      return {
        state: 'authorizationStateWaitPassword',
        isUnknownState: false,
        summary: 'Enter your two-step verification (2FA) password.',
        canCancel: true,
      };
    case 'authorizationStateReady':
      return {
        state: 'authorizationStateReady',
        isUnknownState: false,
        summary: 'Account authorized. Saving session and starting sync.',
        canCancel: false,
      };
    case 'authorizationStateLoggingOut':
      return {
        state: 'authorizationStateLoggingOut',
        isUnknownState: false,
        summary: 'Logging out from Telegram servers.',
        canCancel: false,
      };
    case 'authorizationStateClosing':
      return {
        state: 'authorizationStateClosing',
        isUnknownState: false,
        summary: 'Closing TDLib session safely.',
        canCancel: false,
      };
    case 'authorizationStateClosed':
      return {
        state: 'authorizationStateClosed',
        isUnknownState: false,
        summary: 'Session closed.',
        canCancel: false,
      };
    default:
      return {
        state: 'authorizationStateClosed',
        isUnknownState: true,
        summary: `Received unsupported TDLib authorization state: ${state._}. Cancel and try again.`,
        canCancel: true,
      };
  }
}

export function computeDashboardCounts(
  accountCount: number,
  chats: ReadonlyArray<Pick<ChatRecord, 'telegramId' | 'kind'>>,
  contacts: ReadonlyArray<Pick<ContactRecord, 'telegramId'>>,
  scope: 'selected' | 'all',
): DashboardCounts {
  let channels = 0;
  let supergroups = 0;
  let basicGroups = 0;
  let contactTotal: number;

  if (scope === 'all') {
    const channelIds = new Set<string>();
    const supergroupIds = new Set<string>();
    const basicGroupIds = new Set<string>();
    const contactIds = new Set<string>();

    for (const chat of chats) {
      if (chat.kind === 'channel') {
        channelIds.add(chat.telegramId);
      } else if (chat.kind === 'supergroup') {
        supergroupIds.add(chat.telegramId);
      } else if (chat.kind === 'basic_group') {
        basicGroupIds.add(chat.telegramId);
      }
    }

    for (const contact of contacts) {
      contactIds.add(contact.telegramId);
    }

    channels = channelIds.size;
    supergroups = supergroupIds.size;
    basicGroups = basicGroupIds.size;
    contactTotal = contactIds.size;
  } else {
    for (const chat of chats) {
      if (chat.kind === 'channel') {
        channels += 1;
      } else if (chat.kind === 'supergroup') {
        supergroups += 1;
      } else if (chat.kind === 'basic_group') {
        basicGroups += 1;
      }
    }
    contactTotal = contacts.length;
  }

  return {
    accounts: accountCount,
    channels,
    groups: basicGroups + supergroups,
    supergroups,
    basicGroups,
    contacts: contactTotal,
  };
}

export function parseRetryAfterSeconds(errorCode: number | undefined, message: string): number | null {
  if (errorCode === 429 || /FLOOD_WAIT|retry after/i.test(message)) {
    const retryMatch = /retry after\s+(\d+)/i.exec(message);
    if (retryMatch && retryMatch[1]) {
      const parsed = Number.parseInt(retryMatch[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    const floodMatch = /FLOOD_WAIT_(\d+)/i.exec(message);
    if (floodMatch && floodMatch[1]) {
      const parsed = Number.parseInt(floodMatch[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return 5;
  }
  return null;
}

export function isNonRetryableAuthError(message: string): boolean {
  return /PHONE_CODE_INVALID|PHONE_CODE_EXPIRED|PASSWORD_HASH_INVALID|EMAIL_INVALID|PHONE_NUMBER_INVALID|SESSION_PASSWORD_NEEDED|AUTH_KEY_UNREGISTERED|USER_DEACTIVATED/i.test(
    message,
  );
}

export function isRetryableNetworkError(errorCode: number | undefined, message: string): boolean {
  if (isNonRetryableAuthError(message)) {
    return false;
  }
  if (errorCode === 429) {
    return false;
  }
  if (errorCode === 0 || errorCode === 500 || errorCode === 502 || errorCode === 503 || errorCode === 504) {
    return true;
  }
  return /network|timeout|ECONNRESET|ETIMEDOUT|ENOTFOUND|CONNECTION|TEMPORARILY/i.test(message);
}

export function isSessionTerminatedError(errorCode: number | undefined, message: string): boolean {
  return (
    errorCode === 401 ||
    /AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED|UNAUTHORIZED/i.test(message)
  );
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone || phone.trim().length === 0) {
    return null;
  }
  const clean = phone.trim();
  if (clean.length <= 4) {
    return '••••';
  }
  const tail = clean.slice(-3);
  const prefix = clean.startsWith('+') ? clean.slice(0, 3) : clean.slice(0, 1);
  return `${prefix}••••${tail}`;
}

export function maskApiId(apiId: number): string {
  const s = String(apiId);
  if (s.length <= 3) {
    return '•••';
  }
  return `${s.slice(0, 2)}${'•'.repeat(Math.max(2, s.length - 4))}${s.slice(-2)}`;
}

export function redactSensitiveText(input: string): string {
  return input
    .replace(/\b[a-fA-F0-9]{32}\b/g, '[REDACTED_HEX32]')
    .replace(/\+[1-9]\d{6,14}\b/g, '[REDACTED_PHONE]')
    .replace(/(password|api_hash|apiHash|encryptionKey|code|otp)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, '$1=[REDACTED]')
    .replace(/[A-Za-z0-9+/]{40,}={0,2}/g, '[REDACTED_KEY]');
}

export function formatDisplayName(firstName: string, lastName: string, isDeleted = false): string {
  if (isDeleted) {
    return 'Deleted Account';
  }
  const full = `${firstName} ${lastName}`.trim();
  return full.length > 0 ? full : 'Unnamed';
}

export function toTelegramIdString(id: number | bigint | string): string {
  if (typeof id === 'string') {
    return id;
  }
  return id.toString();
}

export type ParsedTelegramTarget =
  | { kind: 'username'; value: string; normalized: string }
  | { kind: 'invite'; value: string; normalized: string };

/**
 * Parses a Telegram @username, t.me/username, t.me/+hash, t.me/joinchat/hash, or tg://join link.
 * Returns null if the input does not look like a valid Telegram chat target.
 */
export function parseTelegramTarget(raw: string): ParsedTelegramTarget | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  // tg://join?invite=HASH
  const tgJoinMatch = /^tg:\/\/join\?invite=([A-Za-z0-9_-]{4,})$/i.exec(trimmed);
  if (tgJoinMatch && tgJoinMatch[1]) {
    const link = `https://t.me/+${tgJoinMatch[1]}`;
    return { kind: 'invite', value: link, normalized: link };
  }

  // tg://resolve?domain=USERNAME
  const tgResolveMatch = /^tg:\/\/resolve\?domain=([A-Za-z][A-Za-z0-9_]{3,31})$/i.exec(trimmed);
  if (tgResolveMatch && tgResolveMatch[1]) {
    return {
      kind: 'username',
      value: tgResolveMatch[1],
      normalized: `@${tgResolveMatch[1]}`,
    };
  }

  // https://t.me/+HASH or t.me/joinchat/HASH
  const inviteMatch = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/(?:\+|joinchat\/)([A-Za-z0-9_-]{4,})(?:\/?\?.*)?$/i.exec(
    trimmed,
  );
  if (inviteMatch && inviteMatch[1]) {
    const link = `https://t.me/+${inviteMatch[1]}`;
    return { kind: 'invite', value: link, normalized: link };
  }

  // https://t.me/USERNAME
  const urlUserMatch = /^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z][A-Za-z0-9_]{3,31})(?:\/.*|\?.*)?$/i.exec(
    trimmed,
  );
  if (urlUserMatch && urlUserMatch[1]) {
    const reserved = new Set(['joinchat', 'addstickers', 'addemoji', 'proxy', 'socks', 'share', 's', 'c', 'iv']);
    if (reserved.has(urlUserMatch[1].toLowerCase())) {
      return null;
    }
    return {
      kind: 'username',
      value: urlUserMatch[1],
      normalized: `@${urlUserMatch[1]}`,
    };
  }

  // @username or bare username
  const plainUserMatch = /^@?([A-Za-z][A-Za-z0-9_]{3,31})$/.exec(trimmed);
  if (plainUserMatch && plainUserMatch[1]) {
    return {
      kind: 'username',
      value: plainUserMatch[1],
      normalized: `@${plainUserMatch[1]}`,
    };
  }

  return null;
}

export function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Mitigate spreadsheet formula injection when exported files are opened in Excel.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildChatsCsv(
  chats: ReadonlyArray<ChatRecord>,
  accountNames: ReadonlyMap<string, string>,
): string {
  const header = ['Account', 'Account ID', 'Title', 'Type', 'Username', 'Telegram ID', 'Members', 'Role', 'Archived', 'Muted'];
  const lines = [header.join(',')];
  for (const chat of chats) {
    lines.push(
      [
        accountNames.get(chat.accountId) ?? chat.accountId,
        chat.accountId,
        chat.title,
        chat.kind,
        chat.username ? `@${chat.username}` : '',
        chat.telegramId,
        chat.memberCount ?? '',
        chat.role,
        chat.isArchived ? 'yes' : 'no',
        chat.isMuted ? 'yes' : 'no',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function buildContactsCsv(
  contacts: ReadonlyArray<ContactRecord>,
  accountNames: ReadonlyMap<string, string>,
): string {
  const header = ['Account', 'First Name', 'Last Name', 'Username', 'Phone', 'Telegram ID', 'Mutual', 'Deleted'];
  const lines = [header.join(',')];
  for (const contact of contacts) {
    lines.push(
      [
        accountNames.get(contact.accountId) ?? contact.accountId,
        contact.firstName,
        contact.lastName,
        contact.username ? `@${contact.username}` : '',
        contact.phoneNumber ?? '',
        contact.telegramId,
        contact.isMutualContact ? 'yes' : 'no',
        contact.isDeleted ? 'yes' : 'no',
      ]
        .map(csvEscape)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

