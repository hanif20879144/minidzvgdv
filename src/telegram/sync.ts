import type {
  Update as TdUpdate,
  basicGroup as TdBasicGroup,
  chat as TdChat,
  file as TdFile,
  supergroup as TdSupergroup,
  user as TdUser,
} from 'tdlib-types';
import {
  classifyChat,
  extractPrimaryUsername,
  isRetryableNetworkError,
  isSessionTerminatedError,
  parseRetryAfterSeconds,
  toTelegramIdString,
} from '../shared/domain';
import type { SyncProgressState } from '../shared/types';
import type { AppDatabase, ChatUpsertInput, ContactUpsertInput } from '../database';
import { extractTdError, type TdClientLike } from './tdlib-interface';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SyncEngineCallbacks {
  onProgress: (progress: SyncProgressState) => void;
  onDataUpdated: (accountId: string) => void;
  onSessionTerminated: (accountId: string, message: string) => void;
  onLog: (level: 'info' | 'warn' | 'error', msg: string) => void;
}

export class AccountSyncEngine {
  readonly accountId: string;
  private readonly client: TdClientLike;
  private readonly db: AppDatabase;
  private readonly callbacks: SyncEngineCallbacks;

  private readonly chats = new Map<number, TdChat>();
  private readonly users = new Map<number, TdUser>();
  private readonly supergroups = new Map<number, TdSupergroup>();
  private readonly basicGroups = new Map<number, TdBasicGroup>();
  private readonly archivedChatIds = new Set<number>();
  private readonly files = new Map<number, TdFile>();
  private readonly requestedDownloads = new Set<number>();

  private syncing = false;
  private disposed = false;
  private memberQueueRunning = false;
  private currentProgress: SyncProgressState;

  constructor(
    accountId: string,
    client: TdClientLike,
    db: AppDatabase,
    callbacks: SyncEngineCallbacks,
  ) {
    this.accountId = accountId;
    this.client = client;
    this.db = db;
    this.callbacks = callbacks;
    this.currentProgress = {
      accountId,
      phase: 'idle',
      message: 'Idle',
      processed: 0,
      total: null,
      retryAfterSeconds: null,
      isOffline: false,
      lastSyncedAt: db.getAccountById(accountId)?.lastSyncedAt ?? null,
    };
  }

  getProgress(): SyncProgressState {
    return { ...this.currentProgress };
  }

  dispose(): void {
    this.disposed = true;
  }

  handleUpdate(update: TdUpdate): void {
    switch (update._) {
      case 'updateNewChat': {
        this.chats.set(update.chat.id, update.chat);
        this.trackChatPositions(update.chat);
        break;
      }
      case 'updateChatTitle': {
        const existing = this.chats.get(update.chat_id);
        if (existing) {
          this.chats.set(update.chat_id, { ...existing, title: update.title });
        }
        break;
      }
      case 'updateChatPhoto': {
        const existing = this.chats.get(update.chat_id);
        if (existing) {
          this.chats.set(update.chat_id, { ...existing, photo: update.photo });
          if (update.photo?.small) {
            this.files.set(update.photo.small.id, update.photo.small);
          }
        }
        break;
      }
      case 'updateChatPosition': {
        if (update.position.list._ === 'chatListArchive') {
          if (update.position.order !== '0') {
            this.archivedChatIds.add(update.chat_id);
          } else {
            this.archivedChatIds.delete(update.chat_id);
          }
        }
        break;
      }
      case 'updateChatNotificationSettings': {
        const existing = this.chats.get(update.chat_id);
        if (existing) {
          this.chats.set(update.chat_id, {
            ...existing,
            notification_settings: update.notification_settings,
          });
        }
        break;
      }
      case 'updateUser': {
        this.users.set(update.user.id, update.user);
        if (update.user.profile_photo?.small) {
          this.files.set(update.user.profile_photo.small.id, update.user.profile_photo.small);
        }
        break;
      }
      case 'updateSupergroup': {
        this.supergroups.set(update.supergroup.id, update.supergroup);
        break;
      }
      case 'updateBasicGroup': {
        this.basicGroups.set(update.basic_group.id, update.basic_group);
        break;
      }
      case 'updateFile': {
        this.files.set(update.file.id, update.file);
        break;
      }
      default:
        break;
    }
  }

  private trackChatPositions(chat: TdChat): void {
    if (chat.photo?.small) {
      this.files.set(chat.photo.small.id, chat.photo.small);
    }
    const isArchived = chat.positions.some(
      (pos) => pos.list._ === 'chatListArchive' && pos.order !== '0',
    );
    if (isArchived) {
      this.archivedChatIds.add(chat.id);
    }
  }

  private getLocalFilePath(file: TdFile | undefined): string | null {
    if (!file) {
      return null;
    }
    const cached = this.files.get(file.id) ?? file;
    const localPath = cached.local.path;
    if (localPath && localPath.trim().length > 0 && cached.local.is_downloading_completed) {
      return localPath;
    }
    return null;
  }

  private queuePhotoDownload(file: TdFile | undefined): void {
    if (!file || this.disposed) {
      return;
    }
    const cached = this.files.get(file.id) ?? file;
    if (cached.local.is_downloading_completed || this.requestedDownloads.has(file.id)) {
      return;
    }
    this.requestedDownloads.add(file.id);
    void this.client
      .invoke({
        _: 'downloadFile',
        file_id: file.id,
        priority: 1,
        offset: 0,
        limit: 0,
        synchronous: false,
      })
      .catch(() => {
        this.requestedDownloads.delete(file.id);
      });
  }

  private emitProgress(patch: Partial<SyncProgressState>): void {
    this.currentProgress = { ...this.currentProgress, ...patch };
    this.callbacks.onProgress({ ...this.currentProgress });
  }

  private async invokeWithRetry<T>(operationName: string, fn: () => Promise<T>): Promise<T> {
    let attempt = 0;
    const maxAttempts = 4;

    while (!this.disposed) {
      try {
        return await fn();
      } catch (err) {
        const parsed = extractTdError(err);

        if (isSessionTerminatedError(parsed.code, parsed.message)) {
          this.callbacks.onSessionTerminated(
            this.accountId,
            'Session ended from another device. Please log in again.',
          );
          throw err;
        }

        const retryAfter = parseRetryAfterSeconds(parsed.code, parsed.message);
        if (retryAfter !== null) {
          this.callbacks.onLog('warn', `Rate limited during ${operationName}; waiting ${retryAfter}s`);
          for (let remaining = retryAfter; remaining > 0 && !this.disposed; remaining -= 1) {
            this.emitProgress({
              phase: 'rate_limited',
              retryAfterSeconds: remaining,
              message: `Telegram rate limit reached. Retrying ${operationName} in ${remaining}s…`,
            });
            await sleep(1000);
          }
          this.emitProgress({ retryAfterSeconds: null });
          continue;
        }

        if (isRetryableNetworkError(parsed.code, parsed.message) && attempt < maxAttempts - 1) {
          attempt += 1;
          const backoffMs = Math.min(15_000, 1000 * 2 ** attempt);
          this.emitProgress({
            isOffline: true,
            message: `Network issue during ${operationName}. Retrying in ${Math.round(backoffMs / 1000)}s…`,
          });
          await sleep(backoffMs);
          continue;
        }

        throw err;
      }
    }

    throw new Error('Sync disposed');
  }

  async runFullSync(isOffline: boolean): Promise<SyncProgressState> {
    if (this.syncing || this.disposed) {
      return this.getProgress();
    }
    this.syncing = true;

    try {
      this.emitProgress({
        phase: 'loading_chats',
        message: 'Loading main chat list…',
        processed: 0,
        total: null,
        retryAfterSeconds: null,
        isOffline,
      });

      await this.loadAllChatsInList('main');
      this.emitProgress({
        phase: 'loading_chats',
        message: 'Loading archived chat list…',
      });
      await this.loadAllChatsInList('archive');

      const now = new Date().toISOString();
      const chatRows: ChatUpsertInput[] = [];
      const chatsNeedingMemberCounts: Array<{
        chatId: number;
        telegramId: string;
        kind: 'channel' | 'supergroup' | 'basic_group';
        targetId: number;
      }> = [];

      for (const chat of this.chats.values()) {
        const basicGroup =
          chat.type._ === 'chatTypeBasicGroup'
            ? this.basicGroups.get(chat.type.basic_group_id)
            : undefined;
        const supergroup =
          chat.type._ === 'chatTypeSupergroup'
            ? this.supergroups.get(chat.type.supergroup_id)
            : undefined;

        const classification = classifyChat({ chat, basicGroup, supergroup });
        if (!classification) {
          continue;
        }

        const photoFile = chat.photo?.small;
        const photoLocalPath = this.getLocalFilePath(photoFile);
        if (!photoLocalPath) {
          this.queuePhotoDownload(photoFile);
        }

        const telegramId = toTelegramIdString(chat.id);
        chatRows.push({
          accountId: this.accountId,
          telegramId,
          kind: classification.kind,
          title: chat.title || 'Untitled Chat',
          username: classification.username,
          memberCount: classification.memberCount,
          role: classification.role,
          isArchived: this.archivedChatIds.has(chat.id),
          isMuted: (chat.notification_settings?.mute_for ?? 0) > 0,
          photoLocalPath,
          upgradedFromBasicGroupId: classification.upgradedFromBasicGroupId,
          updatedAt: now,
        });

        if (classification.memberCount === null) {
          if (chat.type._ === 'chatTypeSupergroup') {
            chatsNeedingMemberCounts.push({
              chatId: chat.id,
              telegramId,
              kind: classification.kind,
              targetId: chat.type.supergroup_id,
            });
          } else if (chat.type._ === 'chatTypeBasicGroup') {
            chatsNeedingMemberCounts.push({
              chatId: chat.id,
              telegramId,
              kind: 'basic_group',
              targetId: chat.type.basic_group_id,
            });
          }
        }
      }

      this.db.replaceChatsForAccount(this.accountId, chatRows);
      this.callbacks.onDataUpdated(this.accountId);

      this.emitProgress({
        phase: 'loading_contacts',
        message: 'Loading contacts…',
        processed: 0,
        total: null,
      });

      const contactsResult = await this.invokeWithRetry('getContacts', () =>
        this.client.invoke({ _: 'getContacts' }),
      );

      const contactRows: ContactUpsertInput[] = [];
      let processedContacts = 0;
      const totalContacts = contactsResult.user_ids.length;

      for (const userId of contactsResult.user_ids) {
        if (this.disposed) {
          break;
        }
        let user = this.users.get(userId);
        if (!user) {
          user = await this.invokeWithRetry('getUser', () =>
            this.client.invoke({ _: 'getUser', user_id: userId }),
          );
          this.users.set(user.id, user);
        }

        const photoFile = user.profile_photo?.small;
        const photoLocalPath = this.getLocalFilePath(photoFile);
        if (!photoLocalPath) {
          this.queuePhotoDownload(photoFile);
        }

        const isDeleted = user.type._ === 'userTypeDeleted';
        contactRows.push({
          accountId: this.accountId,
          telegramId: toTelegramIdString(user.id),
          firstName: user.first_name,
          lastName: user.last_name,
          username: extractPrimaryUsername(user.usernames),
          phoneNumber: user.phone_number && user.phone_number.trim().length > 0 ? user.phone_number.trim() : null,
          isDeleted,
          isMutualContact: user.is_mutual_contact,
          photoLocalPath,
          updatedAt: new Date().toISOString(),
        });

        processedContacts += 1;
        if (processedContacts % 50 === 0 || processedContacts === totalContacts) {
          this.emitProgress({
            phase: 'loading_contacts',
            message: `Loading contacts (${processedContacts}/${totalContacts})…`,
            processed: processedContacts,
            total: totalContacts,
          });
        }
      }

      this.db.replaceContactsForAccount(this.accountId, contactRows);
      const syncedAt = new Date().toISOString();
      this.db.updateAccountSyncTime(this.accountId, syncedAt);
      this.db.updateAccountStatus(this.accountId, 'ready', 'ready', null);
      this.callbacks.onDataUpdated(this.accountId);

      this.emitProgress({
        phase: 'done',
        message: 'Synced channels, groups, and contacts.',
        processed: totalContacts,
        total: totalContacts,
        retryAfterSeconds: null,
        isOffline: false,
        lastSyncedAt: syncedAt,
      });

      if (chatsNeedingMemberCounts.length > 0) {
        void this.populateMemberCountsQueue(chatsNeedingMemberCounts);
      }

      return this.getProgress();
    } catch (err) {
      const parsed = extractTdError(err);
      this.callbacks.onLog('error', `Sync failed for account ${this.accountId}: ${parsed.message}`);
      this.emitProgress({
        phase: 'error',
        message: parsed.message || 'Failed to sync account data.',
        retryAfterSeconds: null,
      });
      return this.getProgress();
    } finally {
      this.syncing = false;
    }
  }

  private async loadAllChatsInList(listName: 'main' | 'archive'): Promise<void> {
    const chatList =
      listName === 'main' ? ({ _: 'chatListMain' } as const) : ({ _: 'chatListArchive' } as const);

    while (!this.disposed) {
      try {
        await this.client.invoke({
          _: 'loadChats',
          chat_list: chatList,
          limit: 100,
        });
      } catch (err) {
        const parsed = extractTdError(err);
        if (parsed.code === 404) {
          // TDLib returns 404 once every chat in the list is loaded.
          return;
        }
        if (isSessionTerminatedError(parsed.code, parsed.message)) {
          this.callbacks.onSessionTerminated(
            this.accountId,
            'Session ended from another device. Please log in again.',
          );
          throw err;
        }
        const retryAfter = parseRetryAfterSeconds(parsed.code, parsed.message);
        if (retryAfter !== null) {
          for (let remaining = retryAfter; remaining > 0 && !this.disposed; remaining -= 1) {
            this.emitProgress({
              phase: 'rate_limited',
              retryAfterSeconds: remaining,
              message: `Telegram rate limit reached. Retrying chat list in ${remaining}s…`,
            });
            await sleep(1000);
          }
          continue;
        }
        if (isRetryableNetworkError(parsed.code, parsed.message)) {
          await sleep(2000);
          continue;
        }
        throw err;
      }
    }
  }

  private async populateMemberCountsQueue(
    queue: ReadonlyArray<{
      chatId: number;
      telegramId: string;
      kind: 'channel' | 'supergroup' | 'basic_group';
      targetId: number;
    }>,
  ): Promise<void> {
    if (this.memberQueueRunning || this.disposed) {
      return;
    }
    this.memberQueueRunning = true;
    let processed = 0;

    try {
      for (const item of queue) {
        if (this.disposed) {
          break;
        }
        try {
          if (item.kind === 'basic_group') {
            const full = await this.invokeWithRetry('getBasicGroupFullInfo', () =>
              this.client.invoke({
                _: 'getBasicGroupFullInfo',
                basic_group_id: item.targetId,
              }),
            );
            const count = full.members.length > 0 ? full.members.length : null;
            if (count !== null) {
              this.db.updateChatMemberCount(this.accountId, item.telegramId, count);
            }
          } else {
            const full = await this.invokeWithRetry('getSupergroupFullInfo', () =>
              this.client.invoke({
                _: 'getSupergroupFullInfo',
                supergroup_id: item.targetId,
              }),
            );
            const count = full.member_count > 0 ? full.member_count : null;
            if (count !== null) {
              this.db.updateChatMemberCount(this.accountId, item.telegramId, count);
            }
          }
        } catch (err) {
          const parsed = extractTdError(err);
          this.callbacks.onLog(
            'warn',
            `Could not fetch member count for ${item.telegramId}: ${parsed.message}`,
          );
        }

        processed += 1;
        if (processed % 10 === 0 || processed === queue.length) {
          this.callbacks.onDataUpdated(this.accountId);
          this.emitProgress({
            phase: processed === queue.length ? 'done' : 'loading_member_counts',
            message:
              processed === queue.length
                ? 'Sync complete.'
                : `Updating member counts (${processed}/${queue.length})…`,
            processed,
            total: queue.length,
          });
        }

        // Throttled queue to stay polite to Telegram servers.
        await sleep(140);
      }
    } finally {
      this.memberQueueRunning = false;
    }
  }
}
