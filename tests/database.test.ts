import { afterEach, describe, expect, it } from 'vitest';
import { AppDatabase } from '../src/database';

describe('AppDatabase migrations and cascade cleanup', () => {
  const dbs: AppDatabase[] = [];

  afterEach(() => {
    while (dbs.length > 0) {
      dbs.pop()?.close();
    }
  });

  function createDb(): AppDatabase {
    const db = new AppDatabase(':memory:');
    dbs.push(db);
    return db;
  }

  it('applies schema migration v2 and stores 64-bit IDs as text', () => {
    const db = createDb();
    expect(db.getSchemaVersion()).toBe(2);

    db.upsertAccount({
      id: 'acc_alpha',
      telegramId: '90071992547409931',
      firstName: 'বাংলা',
      lastName: 'User',
      username: 'bangla_user',
      phoneNumber: null,
      photoLocalPath: null,
      status: 'ready',
      connectionState: 'ready',
      lastSyncedAt: '2026-12-24T00:00:00.000Z',
      lastError: null,
      createdAt: '2026-12-24T00:00:00.000Z',
    });

    const accounts = db.listAccounts('acc_alpha');
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.telegramId).toBe('90071992547409931');
    expect(accounts[0]?.firstName).toBe('বাংলা');
    expect(accounts[0]?.isActive).toBe(true);
    expect(accounts[0]?.label).toBeNull();
    expect(accounts[0]?.notes).toBeNull();

    db.updateAccountMeta('acc_alpha', 'Main Work', 'Keep muted');
    db.updateAccountName('acc_alpha', 'Updated', 'Name');
    const updated = db.getAccountById('acc_alpha');
    expect(updated?.label).toBe('Main Work');
    expect(updated?.notes).toBe('Keep muted');
    expect(updated?.firstName).toBe('Updated');
    expect(updated?.lastName).toBe('Name');

    // Re-upserting account sync data preserves local label/notes.
    db.upsertAccount({
      id: 'acc_alpha',
      telegramId: '90071992547409931',
      firstName: 'Synced',
      lastName: 'Again',
      username: 'bangla_user',
      phoneNumber: null,
      photoLocalPath: null,
      status: 'ready',
      connectionState: 'ready',
      lastSyncedAt: '2026-12-25T00:00:00.000Z',
      lastError: null,
      createdAt: '2026-12-24T00:00:00.000Z',
    });
    const afterSync = db.getAccountById('acc_alpha');
    expect(afterSync?.label).toBe('Main Work');
    expect(afterSync?.notes).toBe('Keep muted');
    expect(afterSync?.firstName).toBe('Synced');
  });

  it('deduplicates all-accounts chat and contact views, supports non-deduped listing, and cascades deletes', () => {
    const db = createDb();
    for (const [id, tg] of [
      ['acc_1', '1001'],
      ['acc_2', '1002'],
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
        lastSyncedAt: null,
        lastError: null,
        createdAt: '2026-12-24T00:00:00.000Z',
      });
    }

    const now = '2026-12-24T00:00:00.000Z';
    db.replaceChatsForAccount('acc_1', [
      {
        accountId: 'acc_1',
        telegramId: '-100500',
        kind: 'channel',
        title: 'Shared Channel',
        username: 'shared',
        memberCount: 100,
        role: 'owner',
        isArchived: false,
        isMuted: false,
        photoLocalPath: null,
        upgradedFromBasicGroupId: null,
        updatedAt: now,
      },
      {
        accountId: 'acc_1',
        telegramId: '-100600',
        kind: 'supergroup',
        title: 'Only Acc 1 Group',
        username: null,
        memberCount: null,
        role: 'admin',
        isArchived: true,
        isMuted: true,
        photoLocalPath: null,
        upgradedFromBasicGroupId: null,
        updatedAt: now,
      },
    ]);

    db.replaceChatsForAccount('acc_2', [
      {
        accountId: 'acc_2',
        telegramId: '-100500',
        kind: 'channel',
        title: 'Shared Channel',
        username: 'shared',
        memberCount: 100,
        role: 'member',
        isArchived: false,
        isMuted: false,
        photoLocalPath: null,
        upgradedFromBasicGroupId: null,
        updatedAt: now,
      },
    ]);

    db.replaceContactsForAccount('acc_1', [
      {
        accountId: 'acc_1',
        telegramId: '777',
        firstName: 'Amina',
        lastName: '',
        username: 'amina',
        phoneNumber: '+8801700000001',
        isDeleted: false,
        isMutualContact: true,
        photoLocalPath: null,
        updatedAt: now,
      },
    ]);

    expect(db.listChats({ scope: 'all', accountId: null, category: 'channels' })).toHaveLength(1);
    expect(
      db.listChats({ scope: 'all', accountId: null, category: 'channels', dedupe: false }),
    ).toHaveLength(2);
    expect(db.listChats({ scope: 'all', accountId: null, category: 'groups' })).toHaveLength(1);

    db.updateChatArchived('acc_1', '-100500', true);
    db.updateChatMuted('acc_1', '-100500', true);
    const acc1Channels = db.listChats({ scope: 'selected', accountId: 'acc_1', category: 'channels' });
    expect(acc1Channels[0]?.isArchived).toBe(true);
    expect(acc1Channels[0]?.isMuted).toBe(true);

    db.deleteChat('acc_2', '-100500');
    expect(db.listChats({ scope: 'selected', accountId: 'acc_2', category: 'channels' })).toHaveLength(0);
    expect(db.listChats({ scope: 'selected', accountId: 'acc_1', category: 'channels' })).toHaveLength(1);

    // Logout cascade for acc_1 removes acc_1 rows while keeping acc_2 intact.
    expect(db.deleteAccountCascade('acc_1')).toBe(true);
    expect(db.listChats({ scope: 'selected', accountId: 'acc_1', category: 'groups' })).toHaveLength(0);
    expect(db.listContacts({ scope: 'selected', accountId: 'acc_1' })).toHaveLength(0);
  });

  it('persists light and dark theme settings', () => {
    const db = createDb();
    expect(db.getTheme()).toBe('dark');
    db.setTheme('light');
    expect(db.getTheme()).toBe('light');
  });
});
