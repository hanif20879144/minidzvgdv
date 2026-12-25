import { describe, expect, it } from 'vitest';
import type {
  AuthorizationState,
  basicGroup,
  chat,
  supergroup,
} from 'tdlib-types';
import {
  buildChatsCsv,
  buildContactsCsv,
  classifyChat,
  classifyChatMemberRole,
  computeDashboardCounts,
  csvEscape,
  describeAuthorizationState,
  isNonRetryableAuthError,
  isRetryableNetworkError,
  parseRetryAfterSeconds,
  parseTelegramTarget,
  redactSensitiveText,
} from '../src/shared/domain';

function makeSupergroup(overrides: Partial<supergroup> = {}): supergroup {
  return {
    _: 'supergroup',
    id: 100,
    date: 0,
    status: { _: 'chatMemberStatusMember', member_until_date: 0 },
    member_count: 50,
    boost_level: 0,
    has_automatic_translation: false,
    has_linked_chat: false,
    has_location: false,
    sign_messages: false,
    show_message_sender: false,
    is_hidden_from_chat_lists: false,
    join_to_send_messages: false,
    join_by_request: false,
    is_slow_mode_enabled: false,
    is_channel: false,
    is_broadcast_group: false,
    is_forum: false,
    is_direct_messages_group: false,
    is_administered_direct_messages_group: false,
    has_direct_messages_group: false,
    has_forum_tabs: false,
    has_forum_sidebar: false,
    paid_message_star_count: 0,
    ...overrides,
  };
}

function makeBasicGroup(overrides: Partial<basicGroup> = {}): basicGroup {
  return {
    _: 'basicGroup',
    id: 200,
    member_count: 15,
    status: { _: 'chatMemberStatusMember', member_until_date: 0 },
    is_active: true,
    upgraded_to_supergroup_id: 0,
    ...overrides,
  };
}

function makeChat(type: chat['type'], id = 1, title = 'Test Chat'): chat {
  return {
    _: 'chat',
    id,
    type,
    title,
    accent_color_id: 0,
    background_custom_emoji_id: '0',
    profile_accent_color_id: -1,
    profile_background_custom_emoji_id: '0',
    permissions: {
      _: 'chatPermissions',
      can_send_basic_messages: true,
      can_send_audios: true,
      can_send_documents: true,
      can_send_photos: true,
      can_send_videos: true,
      can_send_video_notes: true,
      can_send_voice_notes: true,
      can_send_polls: true,
      can_send_other_messages: true,
      can_add_link_previews: true,
      can_edit_tag: false,
      can_change_info: false,
      can_invite_users: false,
      can_pin_messages: false,
      can_create_topics: false,
      can_react_to_messages: true,
    },
    positions: [],
    chat_lists: [],
    has_protected_content: false,
    is_translatable: false,
    is_marked_as_unread: false,
    is_marked_as_spam: false,
    has_welcome_messages: false,
    video_chat: {
      _: 'videoChat',
      group_call_id: 0,
      has_participants: false,
    },
    view_as_topics: false,
    has_scheduled_messages: false,
    can_be_deleted_only_for_self: false,
    can_be_deleted_for_all_users: false,
    can_be_reported: false,
    default_disable_notification: false,
    unread_count: 0,
    last_read_inbox_message_id: 0,
    last_read_outbox_message_id: 0,
    unread_mention_count: 0,
    unread_reaction_count: 0,
    unread_poll_vote_count: 0,
    notification_settings: {
      _: 'chatNotificationSettings',
      use_default_mute_for: true,
      mute_for: 0,
      use_default_sound: true,
      sound_id: '0',
      use_default_show_preview: true,
      show_preview: true,
      use_default_mute_stories: true,
      mute_stories: false,
      use_default_story_sound: true,
      story_sound_id: '0',
      use_default_show_story_poster: true,
      show_story_poster: true,
      use_default_disable_pinned_message_notifications: true,
      disable_pinned_message_notifications: false,
      use_default_disable_mention_notifications: true,
      disable_mention_notifications: false,
    },
    available_reactions: { _: 'chatAvailableReactionsAll', max_reaction_count: 1 },
    message_auto_delete_time: 0,
    reply_markup_message_id: 0,
    client_data: '',
  };
}

describe('authorization state handling', () => {
  const allStates: AuthorizationState[] = [
    { _: 'authorizationStateWaitTdlibParameters' },
    { _: 'authorizationStateWaitPhoneNumber' },
    {
      _: 'authorizationStateWaitPremiumPurchase',
      store_product_id: 'prod',
      premium_day_count: 30,
      support_email_address: 'support@example.com',
      support_email_subject: 'Login',
    },
    {
      _: 'authorizationStateWaitEmailAddress',
      allow_apple_id: false,
      allow_google_id: false,
    },
    {
      _: 'authorizationStateWaitEmailCode',
      allow_apple_id: false,
      allow_google_id: false,
      code_info: {
        _: 'emailAddressAuthenticationCodeInfo',
        email_address_pattern: 'a***@example.com',
        length: 6,
      },
    },
    {
      _: 'authorizationStateWaitCode',
      code_info: {
        _: 'authenticationCodeInfo',
        phone_number: '+8801712345678',
        type: { _: 'authenticationCodeTypeSms', length: 5 },
        timeout: 60,
      },
    },
    {
      _: 'authorizationStateWaitOtherDeviceConfirmation',
      link: 'tg://login?token=abc',
    },
    { _: 'authorizationStateWaitRegistration' },
    {
      _: 'authorizationStateWaitPassword',
      password_hint: 'pet',
      has_recovery_email_address: false,
      has_passport_data: false,
      recovery_email_address_pattern: '',
    },
    { _: 'authorizationStateReady' },
    { _: 'authorizationStateLoggingOut' },
    { _: 'authorizationStateClosing' },
    { _: 'authorizationStateClosed' },
  ];

  it('handles every TDLib 1.8.72 authorization state without unknown fallback', () => {
    for (const s of allStates) {
      const desc = describeAuthorizationState(s);
      expect(desc.isUnknownState).toBe(false);
      expect(desc.summary.length).toBeGreaterThan(0);
    }
  });

  it('reports unknown future state gracefully', () => {
    const desc = describeAuthorizationState({ _: 'authorizationStateFutureCheck' });
    expect(desc.isUnknownState).toBe(true);
    expect(desc.canCancel).toBe(true);
    expect(desc.summary).toContain('authorizationStateFutureCheck');
  });
});

describe('chat classification and upgrade deduplication', () => {
  it('classifies broadcast supergroup as channel', () => {
    const res = classifyChat({
      chat: makeChat({ _: 'chatTypeSupergroup', supergroup_id: 1, is_channel: true }),
      supergroup: makeSupergroup({ id: 1, is_channel: true, member_count: 1200 }),
    });
    expect(res).toEqual({
      kind: 'channel',
      role: 'member',
      username: null,
      memberCount: 1200,
      upgradedFromBasicGroupId: null,
    });
  });

  it('classifies non-channel supergroup as supergroup', () => {
    const res = classifyChat({
      chat: makeChat({ _: 'chatTypeSupergroup', supergroup_id: 2, is_channel: false }),
      supergroup: makeSupergroup({
        id: 2,
        is_channel: false,
        status: {
          _: 'chatMemberStatusAdministrator',
          can_be_edited: false,
          rights: {
            _: 'chatAdministratorRights',
            can_manage_chat: true,
            can_change_info: false,
            can_post_messages: false,
            can_edit_messages: false,
            can_delete_messages: false,
            can_invite_users: false,
            can_restrict_members: false,
            can_pin_messages: false,
            can_manage_topics: false,
            can_promote_members: false,
            can_manage_video_chats: false,
            can_post_stories: false,
            can_edit_stories: false,
            can_delete_stories: false,
            can_manage_direct_messages: false,
            can_manage_tags: false,
            can_send_welcome_messages: false,
            is_anonymous: false,
          },
        },
        member_count: 0,
      }),
    });
    expect(res?.kind).toBe('supergroup');
    expect(res?.role).toBe('admin');
    expect(res?.memberCount).toBeNull();
  });

  it('skips basic group that was upgraded to a supergroup', () => {
    const res = classifyChat({
      chat: makeChat({ _: 'chatTypeBasicGroup', basic_group_id: 200 }),
      basicGroup: makeBasicGroup({ id: 200, upgraded_to_supergroup_id: 999 }),
    });
    expect(res).toBeNull();
  });

  it('excludes chats where user is left, banned, or restricted non-member', () => {
    expect(classifyChatMemberRole({ _: 'chatMemberStatusLeft' })).toBeNull();
    expect(classifyChatMemberRole({ _: 'chatMemberStatusBanned', banned_until_date: 0 })).toBeNull();
    expect(
      classifyChatMemberRole({
        _: 'chatMemberStatusRestricted',
        is_member: false,
        restricted_until_date: 0,
        permissions: makeChat({ _: 'chatTypeBasicGroup', basic_group_id: 1 }).permissions,
      }),
    ).toBeNull();
    expect(
      classifyChatMemberRole({
        _: 'chatMemberStatusRestricted',
        is_member: true,
        restricted_until_date: 0,
        permissions: makeChat({ _: 'chatTypeBasicGroup', basic_group_id: 1 }).permissions,
      }),
    ).toBe('member');
  });

  it('counts unique chats and contacts in all-accounts scope with supergroups as subset of groups', () => {
    const counts = computeDashboardCounts(
      2,
      [
        { telegramId: '-1001', kind: 'channel' },
        { telegramId: '-1001', kind: 'channel' },
        { telegramId: '-1002', kind: 'supergroup' },
        { telegramId: '-1002', kind: 'supergroup' },
        { telegramId: '-2003', kind: 'basic_group' },
      ],
      [
        { telegramId: '501' },
        { telegramId: '501' },
        { telegramId: '502' },
      ],
      'all',
    );
    expect(counts).toEqual({
      accounts: 2,
      channels: 1,
      groups: 2,
      supergroups: 1,
      basicGroups: 1,
      contacts: 2,
    });
  });
});

describe('429 rate-limit, retry, and redaction helpers', () => {
  it('parses retry after seconds for HTTP 429 and FLOOD_WAIT', () => {
    expect(parseRetryAfterSeconds(429, 'Too Many Requests: retry after 27')).toBe(27);
    expect(parseRetryAfterSeconds(undefined, 'FLOOD_WAIT_42')).toBe(42);
    expect(parseRetryAfterSeconds(400, 'PHONE_CODE_INVALID')).toBeNull();
  });

  it('never retries invalid auth errors', () => {
    expect(isNonRetryableAuthError('PHONE_CODE_INVALID')).toBe(true);
    expect(isRetryableNetworkError(400, 'PHONE_CODE_INVALID')).toBe(false);
    expect(isRetryableNetworkError(400, 'PASSWORD_HASH_INVALID')).toBe(false);
    expect(isRetryableNetworkError(503, 'Service unavailable')).toBe(true);
  });

  it('redacts sensitive data before logging', () => {
    const sanitized = redactSensitiveText(
      'login phone=+8801712345678 hash=0123456789abcdef0123456789abcdef password="secret" code=12345',
    );
    expect(sanitized).not.toContain('+8801712345678');
    expect(sanitized).not.toContain('0123456789abcdef0123456789abcdef');
    expect(sanitized).not.toContain('secret');
    expect(sanitized).not.toContain('12345');
  });
});

describe('Telegram target parsing and CSV export helpers', () => {
  it('parses usernames, t.me links, invite hashes, and tg:// links', () => {
    expect(parseTelegramTarget('@ExampleGroup')).toEqual({
      kind: 'username',
      value: 'ExampleGroup',
      normalized: '@ExampleGroup',
    });
    expect(parseTelegramTarget('example_chan')).toEqual({
      kind: 'username',
      value: 'example_chan',
      normalized: '@example_chan',
    });
    expect(parseTelegramTarget('https://t.me/ExampleGroup/42')).toEqual({
      kind: 'username',
      value: 'ExampleGroup',
      normalized: '@ExampleGroup',
    });
    expect(parseTelegramTarget('tg://resolve?domain=NewsBD')).toEqual({
      kind: 'username',
      value: 'NewsBD',
      normalized: '@NewsBD',
    });
    expect(parseTelegramTarget('https://t.me/+AbCdEf_1234')).toEqual({
      kind: 'invite',
      value: 'https://t.me/+AbCdEf_1234',
      normalized: 'https://t.me/+AbCdEf_1234',
    });
    expect(parseTelegramTarget('t.me/joinchat/ZzYyXx9876')).toEqual({
      kind: 'invite',
      value: 'https://t.me/+ZzYyXx9876',
      normalized: 'https://t.me/+ZzYyXx9876',
    });
    expect(parseTelegramTarget('tg://join?invite=InviteCode99')).toEqual({
      kind: 'invite',
      value: 'https://t.me/+InviteCode99',
      normalized: 'https://t.me/+InviteCode99',
    });
  });

  it('rejects empty, invalid, and reserved Telegram links', () => {
    expect(parseTelegramTarget('')).toBeNull();
    expect(parseTelegramTarget('   ')).toBeNull();
    expect(parseTelegramTarget('ab')).toBeNull();
    expect(parseTelegramTarget('https://t.me/joinchat')).toBeNull();
    expect(parseTelegramTarget('https://t.me/addstickers/pack')).toBeNull();
    expect(parseTelegramTarget('https://example.com/group')).toBeNull();
  });

  it('escapes CSV values and neutralizes formula injection', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('hello, "world"')).toBe('"hello, ""world"""');
    expect(csvEscape('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(csvEscape('+8801700000000')).toBe("'+8801700000000");
    expect(csvEscape('@user')).toBe("'@user");
  });

  it('builds UTF-8 BOM CSV output for chats and contacts', () => {
    const names = new Map<string, string>([['acc_1', 'Work Account']]);
    const chatsCsv = buildChatsCsv(
      [
        {
          accountId: 'acc_1',
          telegramId: '-100123',
          kind: 'channel',
          title: 'বাংলা, News',
          username: 'bangla_news',
          memberCount: 450,
          role: 'member',
          isArchived: true,
          isMuted: false,
          photoUrl: null,
          upgradedFromBasicGroupId: null,
          updatedAt: '2026-12-25T00:00:00.000Z',
        },
      ],
      names,
    );
    expect(chatsCsv.startsWith('\uFEFF')).toBe(true);
    expect(chatsCsv).toContain('"বাংলা, News"');
    expect(chatsCsv).toContain("'@bangla_news");
    expect(chatsCsv).toContain(',yes,no');

    const contactsCsv = buildContactsCsv(
      [
        {
          accountId: 'acc_1',
          telegramId: '999',
          firstName: 'Rahim',
          lastName: 'Uddin',
          username: 'rahim',
          phoneNumber: '+8801700000000',
          isDeleted: false,
          isMutualContact: true,
          photoUrl: null,
          updatedAt: '2026-12-25T00:00:00.000Z',
        },
      ],
      names,
    );
    expect(contactsCsv.startsWith('\uFEFF')).toBe(true);
    expect(contactsCsv).toContain('Work Account,Rahim,Uddin');
    expect(contactsCsv).toContain("'+8801700000000");
    expect(contactsCsv).toContain(',yes,no');
  });
});
