"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractPrimaryUsername = extractPrimaryUsername;
exports.classifyChatMemberRole = classifyChatMemberRole;
exports.classifyChat = classifyChat;
exports.mapConnectionState = mapConnectionState;
exports.describeAuthorizationState = describeAuthorizationState;
exports.computeDashboardCounts = computeDashboardCounts;
exports.parseRetryAfterSeconds = parseRetryAfterSeconds;
exports.isNonRetryableAuthError = isNonRetryableAuthError;
exports.isRetryableNetworkError = isRetryableNetworkError;
exports.isSessionTerminatedError = isSessionTerminatedError;
exports.maskPhoneNumber = maskPhoneNumber;
exports.maskApiId = maskApiId;
exports.redactSensitiveText = redactSensitiveText;
exports.formatDisplayName = formatDisplayName;
exports.toTelegramIdString = toTelegramIdString;
function extractPrimaryUsername(usernames) {
    if (!usernames) {
        return null;
    }
    const first = usernames.active_usernames.find((item) => item.trim().length > 0);
    return first ? first.trim() : null;
}
function classifyChatMemberRole(status) {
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
            const _exhaustive = status;
            void _exhaustive;
            return null;
        }
    }
}
/**
 * Classifies a TDLib chat into channel, supergroup, or basic_group.
 * Returns null if the chat is private/secret, upgraded from a basic group,
 * or if the current user is no longer owner/admin/member.
 */
function classifyChat(input) {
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
        const kind = chat.type.is_channel || supergroup.is_channel ? 'channel' : 'supergroup';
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
function mapConnectionState(state) {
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
            const _exhaustive = state;
            void _exhaustive;
            return 'connecting';
        }
    }
}
function describeAuthorizationState(state) {
    const known = state;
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
function computeDashboardCounts(accountCount, chats, contacts, scope) {
    let channels = 0;
    let supergroups = 0;
    let basicGroups = 0;
    let contactTotal;
    if (scope === 'all') {
        const channelIds = new Set();
        const supergroupIds = new Set();
        const basicGroupIds = new Set();
        const contactIds = new Set();
        for (const chat of chats) {
            if (chat.kind === 'channel') {
                channelIds.add(chat.telegramId);
            }
            else if (chat.kind === 'supergroup') {
                supergroupIds.add(chat.telegramId);
            }
            else if (chat.kind === 'basic_group') {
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
    }
    else {
        for (const chat of chats) {
            if (chat.kind === 'channel') {
                channels += 1;
            }
            else if (chat.kind === 'supergroup') {
                supergroups += 1;
            }
            else if (chat.kind === 'basic_group') {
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
function parseRetryAfterSeconds(errorCode, message) {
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
function isNonRetryableAuthError(message) {
    return /PHONE_CODE_INVALID|PHONE_CODE_EXPIRED|PASSWORD_HASH_INVALID|EMAIL_INVALID|PHONE_NUMBER_INVALID|SESSION_PASSWORD_NEEDED|AUTH_KEY_UNREGISTERED|USER_DEACTIVATED/i.test(message);
}
function isRetryableNetworkError(errorCode, message) {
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
function isSessionTerminatedError(errorCode, message) {
    return (errorCode === 401 ||
        /AUTH_KEY_UNREGISTERED|SESSION_REVOKED|SESSION_EXPIRED|USER_DEACTIVATED|UNAUTHORIZED/i.test(message));
}
function maskPhoneNumber(phone) {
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
function maskApiId(apiId) {
    const s = String(apiId);
    if (s.length <= 3) {
        return '•••';
    }
    return `${s.slice(0, 2)}${'•'.repeat(Math.max(2, s.length - 4))}${s.slice(-2)}`;
}
function redactSensitiveText(input) {
    return input
        .replace(/\b[a-fA-F0-9]{32}\b/g, '[REDACTED_HEX32]')
        .replace(/\+[1-9]\d{6,14}\b/g, '[REDACTED_PHONE]')
        .replace(/(password|api_hash|apiHash|encryptionKey|code|otp)\s*[:=]\s*["']?[^\s"',}]+["']?/gi, '$1=[REDACTED]')
        .replace(/[A-Za-z0-9+/]{40,}={0,2}/g, '[REDACTED_KEY]');
}
function formatDisplayName(firstName, lastName, isDeleted = false) {
    if (isDeleted) {
        return 'Deleted Account';
    }
    const full = `${firstName} ${lastName}`.trim();
    return full.length > 0 ? full : 'Unnamed';
}
function toTelegramIdString(id) {
    if (typeof id === 'string') {
        return id;
    }
    return id.toString();
}
//# sourceMappingURL=domain.js.map