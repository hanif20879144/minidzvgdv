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

  it('applies schema migration v1 and stores 64-bit IDs as text', () => {
    const db = createDb();
    expect(db.getSchemaVersion()).toBe(1);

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
  });

  it('deduplicates all-accounts chat and contact views and cascades deletes on logout', () => {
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
    expect(db.listChats({ scope: 'all', accountId: null, category: 'groups' })).toHaveLength(1);

    // Logout cascade for acc_1 removes acc_1 rows while keeping acc_2 intact.
    expect(db.deleteAccountCascade('acc_1')).toBe(true);
    expect(db.listChats({ scope: 'selected', accountId: 'acc_1', category: 'groups' })).toHaveLength(0);
    expect(db.listContacts({ scope: 'selected', accountId: 'acc_1' })).toHaveLength(0);
    expect(db.listChats({ scope: 'selected', accountId: 'acc_2', category: 'channels' })).toHaveLength(1);
  });

  it('persists light and dark theme settings', () => {
    const db = createDb();
    expect(db.getTheme()).toBe('dark');
    db.setTheme('light');
    expect(db.getTheme()).toBe('light');
  });
});
