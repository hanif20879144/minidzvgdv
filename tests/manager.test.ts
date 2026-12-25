import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Update as TdUpdate } from 'tdlib-types';
import { AppDatabase } from '../src/database';
import type { CredentialStore } from '../src/main/credentials';
import { TelegramAccountManager } from '../src/telegram/manager';
import type { TdClientLike } from '../src/telegram/tdlib-interface';

// Fake TDLib client allowed strictly inside tests/.
class FakeTdClient implements TdClientLike {
  readonly calls: Array<{ _: string }> = [];
  private closed = false;
  private updateListeners: Array<(u: TdUpdate) => void> = [];
  private errorListeners: Array<(e: unknown) => void> = [];

  on(event: 'update' | 'error', listener: ((u: TdUpdate) => void) | ((e: unknown) => void)): void {
    if (event === 'update') {
      this.updateListeners.push(listener as (u: TdUpdate) => void);
    } else {
      this.errorListeners.push(listener as (e: unknown) => void);
    }
  }

  off(event: 'update' | 'error', listener: ((u: TdUpdate) => void) | ((e: unknown) => void)): void {
    if (event === 'update') {
      this.updateListeners = this.updateListeners.filter((l) => l !== listener);
    } else {
      this.errorListeners = this.errorListeners.filter((l) => l !== listener);
    }
  }

  emitUpdate(update: TdUpdate): void {
    for (const l of [...this.updateListeners]) {
      l(update);
    }
  }

  async invoke(request: { _: string }): Promise<never> {
    this.calls.push(request);
    if (request._ === 'getAuthorizationState') {
      return { _: 'authorizationStateWaitPhoneNumber' } as never;
    }
    if (request._ === 'logOut') {
      this.closed = true;
      this.emitUpdate({
        _: 'updateAuthorizationState',
        authorization_state: { _: 'authorizationStateClosed' },
      });
      return { _: 'ok' } as never;
    }
    if (request._ === 'loadChats') {
      const err = new Error('Not Found') as Error & { code: number };
      err.code = 404;
      throw err;
    }
    if (request._ === 'getContacts') {
      return { _: 'users', total_count: 0, user_ids: [] } as never;
    }
    return { _: 'ok' } as never;
  }

  async close(): Promise<void> {
    this.closed = true;
    this.emitUpdate({
      _: 'updateAuthorizationState',
      authorization_state: { _: 'authorizationStateClosed' },
    });
  }

  isClosed(): boolean {
    return this.closed;
  }
}

describe('TelegramAccountManager logout and cancel cleanup', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('calls logOut, waits for closed, and deletes only that account folder and rows', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tam-test-'));
    tempDirs.push(tempRoot);

    const db = new AppDatabase(':memory:');
    db.upsertAccount({
      id: 'acc_remove',
      telegramId: '101',
      firstName: 'Remove',
      lastName: 'Me',
      username: null,
      phoneNumber: null,
      photoLocalPath: null,
      status: 'ready',
      connectionState: 'ready',
      lastSyncedAt: null,
      lastError: null,
      createdAt: '2026-12-24T00:00:00.000Z',
    });
    db.upsertAccount({
      id: 'acc_keep',
      telegramId: '202',
      firstName: 'Keep',
      lastName: 'Me',
      username: null,
      phoneNumber: null,
      photoLocalPath: null,
      status: 'ready',
      connectionState: 'ready',
      lastSyncedAt: null,
      lastError: null,
      createdAt: '2026-12-24T00:00:00.000Z',
    });

    const keepDir = path.join(tempRoot, 'acc_keep');
    fs.mkdirSync(keepDir, { recursive: true });
    fs.writeFileSync(path.join(keepDir, 'marker.txt'), 'keep');

    const fakeCredentials = {
      isEncryptionAvailable: () => true,
      load: () => ({ apiId: 123456, apiHash: '0123456789abcdef0123456789abcdef', updatedAt: '' }),
      getOrCreateAccountDbKey: () => 'fake-base64-key',
    } as unknown as CredentialStore;

    const createdClients: FakeTdClient[] = [];
    const manager = new TelegramAccountManager(
      tempRoot,
      db,
      fakeCredentials,
      () => {
        const c = new FakeTdClient();
        createdClients.push(c);
        return c;
      },
      {
        onAuthFlowChanged: vi.fn(),
        onAccountsChanged: vi.fn(),
        onSyncProgress: vi.fn(),
        onDataUpdated: vi.fn(),
        onLog: vi.fn(),
        appVersion: '0.1.0',
        deviceModel: 'test',
        systemVersion: 'test',
        systemLanguageCode: 'en',
      },
    );

    await manager.reconnectSingleAccount('acc_remove');
    await manager.logoutAccount('acc_remove');

    expect(createdClients[0]?.calls.some((c) => c._ === 'logOut')).toBe(true);
    expect(fs.existsSync(path.join(tempRoot, 'acc_remove'))).toBe(false);
    expect(fs.existsSync(path.join(tempRoot, 'acc_keep', 'marker.txt'))).toBe(true);
    expect(db.getAccountById('acc_remove')).toBeNull();
    expect(db.getAccountById('acc_keep')).not.toBeNull();

    await manager.closeAll(1000);
    db.close();
  });

  it('sends setTdlibParameters only once when update and getAuthorizationState race', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tam-test-'));
    tempDirs.push(tempRoot);

    const db = new AppDatabase(':memory:');
    const fakeCredentials = {
      isEncryptionAvailable: () => true,
      load: () => ({ apiId: 123456, apiHash: '0123456789abcdef0123456789abcdef', updatedAt: '' }),
      getOrCreateAccountDbKey: () => 'fake-base64-key',
    } as unknown as CredentialStore;

    let setParamsCount = 0;
    let activeClient: FakeTdClient | null = null;
    const manager = new TelegramAccountManager(
      tempRoot,
      db,
      fakeCredentials,
      () => {
        const c = new FakeTdClient();
        const origInvoke = c.invoke.bind(c);
        c.invoke = async (request: { _: string }) => {
          c.calls.push(request);
          if (request._ === 'getAuthorizationState') {
            // Simulate real TDLib emitting the update before getAuthorizationState resolves.
            c.emitUpdate({
              _: 'updateAuthorizationState',
              authorization_state: { _: 'authorizationStateWaitTdlibParameters' },
            });
            return { _: 'authorizationStateWaitTdlibParameters' } as never;
          }
          if (request._ === 'setTdlibParameters') {
            setParamsCount += 1;
            if (setParamsCount > 1) {
              throw new Error('Unexpected setTdlibParameters');
            }
            c.emitUpdate({
              _: 'updateAuthorizationState',
              authorization_state: { _: 'authorizationStateWaitPhoneNumber' },
            });
            return { _: 'ok' } as never;
          }
          return origInvoke(request);
        };
        activeClient = c;
        return c;
      },
      {
        onAuthFlowChanged: vi.fn(),
        onAccountsChanged: vi.fn(),
        onSyncProgress: vi.fn(),
        onDataUpdated: vi.fn(),
        onLog: vi.fn(),
        appVersion: '0.1.0',
        deviceModel: 'test',
        systemVersion: 'test',
        systemLanguageCode: 'en',
      },
    );

    const snapshot = await manager.startAddAccount();
    expect(activeClient).not.toBeNull();
    expect(setParamsCount).toBe(1);
    expect(snapshot.state).toBe('authorizationStateWaitPhoneNumber');
    expect(snapshot.error).toBeNull();

    await manager.closeAll(1000);
    db.close();
  });

  it('runs bulk leave, bulk edit profile, and pauses bulk join on FLOOD_WAIT', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tam-test-'));
    tempDirs.push(tempRoot);

    const db = new AppDatabase(':memory:');
    const now = '2026-12-25T00:00:00.000Z';
    for (const [id, tg] of [
      ['acc_1', '101'],
      ['acc_2', '202'],
    ] as const) {
      db.upsertAccount({
        id,
        telegramId: tg,
        firstName: id,
        lastName: '',
        username: null,
        phoneNumber: null,
        photoLocalPath: null,
        status: 'ready',
        connectionState: 'ready',
        lastSyncedAt: now,
        lastError: null,
        createdAt: now,
      });
    }
    db.replaceChatsForAccount('acc_1', [
      {
        accountId: 'acc_1',
        telegramId: '-100777',
        kind: 'channel',
        title: 'Leave Me',
        username: 'leave_me',
        memberCount: 25,
        role: 'member',
        isArchived: false,
        isMuted: false,
        photoLocalPath: null,
        upgradedFromBasicGroupId: null,
        updatedAt: now,
      },
    ]);

    const fakeCredentials = {
      isEncryptionAvailable: () => true,
      load: () => ({ apiId: 123456, apiHash: '0123456789abcdef0123456789abcdef', updatedAt: '' }),
      getOrCreateAccountDbKey: () => 'fake-base64-key',
    } as unknown as CredentialStore;

    const clients: FakeTdClient[] = [];
    let joinCalls = 0;
    let latestJob: import('../src/shared/types').BulkJobSnapshot | null = null;

    const waitForJobDone = async (): Promise<import('../src/shared/types').BulkJobSnapshot> => {
      const deadline = Date.now() + 2000;
      while (Date.now() < deadline) {
        if (latestJob && latestJob.status !== 'running') {
          return latestJob;
        }
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('Timed out waiting for bulk job to finish');
    };

    const manager = new TelegramAccountManager(
      tempRoot,
      db,
      fakeCredentials,
      () => {
        const c = new FakeTdClient();
        const origInvoke = c.invoke.bind(c);
        c.invoke = async (request: { _: string }) => {
          c.calls.push(request);
          if (request._ === 'getAuthorizationState') {
            c.emitUpdate({
              _: 'updateAuthorizationState',
              authorization_state: { _: 'authorizationStateReady' },
            });
            return { _: 'authorizationStateReady' } as never;
          }
          if (request._ === 'getMe') {
            const idx = clients.indexOf(c);
            return {
              _: 'user',
              id: idx === 0 ? 101 : 202,
              first_name: idx === 0 ? 'acc_1' : 'acc_2',
              last_name: '',
            } as never;
          }
          if (request._ === 'searchPublicChat') {
            return {
              _: 'chat',
              id: -100999,
              title: 'Target Channel',
              type: { _: 'chatTypeSupergroup', supergroup_id: 999, is_channel: true },
            } as never;
          }
          if (request._ === 'joinChat') {
            joinCalls += 1;
            if (joinCalls === 1) {
              const err = new Error('FLOOD_WAIT_30') as Error & { code: number };
              err.code = 429;
              throw err;
            }
            return { _: 'ok' } as never;
          }
          return origInvoke(request);
        };
        clients.push(c);
        return c;
      },
      {
        onAuthFlowChanged: vi.fn(),
        onAccountsChanged: vi.fn(),
        onSyncProgress: vi.fn(),
        onDataUpdated: vi.fn(),
        onBulkJobChanged: (job) => {
          latestJob = job;
        },
        onLog: vi.fn(),
        appVersion: '0.1.0',
        deviceModel: 'test',
        systemVersion: 'test',
        systemLanguageCode: 'en',
      },
    );

    await manager.reconnectSingleAccount('acc_1');
    await manager.reconnectSingleAccount('acc_2');
    await new Promise((r) => setTimeout(r, 30));

    // Bulk leave deletes chat from SQLite and invokes leaveChat.
    await manager.startBulkLeave(
      [{ accountId: 'acc_1', telegramId: '-100777', title: 'Leave Me' }],
      0,
    );
    const leaveResult = await waitForJobDone();
    expect(leaveResult.status).toBe('completed');
    expect(leaveResult.succeeded).toBe(1);
    expect(clients[0]?.calls.some((c) => c._ === 'leaveChat')).toBe(true);
    expect(db.listChats({ scope: 'selected', accountId: 'acc_1', category: 'channels' })).toHaveLength(0);

    // Bulk edit profile invokes setName and setBio and updates SQLite.
    await manager.startBulkEditProfile({
      accountIds: ['acc_1'],
      firstName: 'NewFirst',
      lastName: 'NewLast',
      bio: 'Hello bio',
      delaySeconds: 0,
    });
    const editResult = await waitForJobDone();
    expect(editResult.status).toBe('completed');
    expect(editResult.succeeded).toBe(1);
    expect(clients[0]?.calls.some((c) => c._ === 'setName')).toBe(true);
    expect(clients[0]?.calls.some((c) => c._ === 'setBio')).toBe(true);
    expect(db.getAccountById('acc_1')?.firstName).toBe('NewFirst');
    expect(db.getAccountById('acc_1')?.lastName).toBe('NewLast');

    // Bulk join stops cleanly when Telegram returns FLOOD_WAIT.
    await manager.startBulkJoin('@target_channel', ['acc_1', 'acc_2'], 0);
    const joinResult = await waitForJobDone();
    expect(joinResult.status).toBe('rate_limited');
    expect(joinResult.retryAfterSeconds).toBe(30);
    expect(joinResult.failed).toBe(1);
    expect(joinResult.skipped).toBe(1);
    expect(joinCalls).toBe(1);

    await manager.closeAll(1000);
    db.close();
  });
});

