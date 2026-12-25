import Database from 'better-sqlite3';
import type {
  AccountRecord,
  AccountStatus,
  ChatKind,
  ChatRecord,
  ConnectionStateLabel,
  ContactRecord,
  MemberRole,
  ThemeMode,
} from '../shared/types';

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: ReadonlyArray<Migration> = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        telegram_id TEXT NOT NULL UNIQUE,
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        username TEXT,
        phone_number TEXT,
        photo_local_path TEXT,
        status TEXT NOT NULL DEFAULT 'connecting',
        connection_state TEXT NOT NULL DEFAULT 'connecting',
        last_synced_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS chats (
        account_id TEXT NOT NULL,
        telegram_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('channel', 'supergroup', 'basic_group')),
        title TEXT NOT NULL DEFAULT '',
        username TEXT,
        member_count INTEGER,
        role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
        is_archived INTEGER NOT NULL DEFAULT 0,
        photo_local_path TEXT,
        upgraded_from_basic_group_id TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, telegram_id),
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_chats_account_kind ON chats(account_id, kind);
      CREATE INDEX IF NOT EXISTS idx_chats_telegram_id ON chats(telegram_id);

      CREATE TABLE IF NOT EXISTS contacts (
        account_id TEXT NOT NULL,
        telegram_id TEXT NOT NULL,
        first_name TEXT NOT NULL DEFAULT '',
        last_name TEXT NOT NULL DEFAULT '',
        username TEXT,
        phone_number TEXT,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        is_mutual_contact INTEGER NOT NULL DEFAULT 0,
        photo_local_path TEXT,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (account_id, telegram_id),
        FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_contacts_telegram_id ON contacts(telegram_id);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'chat_mute_and_account_meta',
    sql: `
      ALTER TABLE chats ADD COLUMN is_muted INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE accounts ADD COLUMN label TEXT;
      ALTER TABLE accounts ADD COLUMN notes TEXT;
    `,
  },
];

interface AccountRow {
  id: string;
  telegram_id: string;
  first_name: string;
  last_name: string;
  username: string | null;
  phone_number: string | null;
  photo_local_path: string | null;
  status: AccountStatus;
  connection_state: ConnectionStateLabel;
  last_synced_at: string | null;
  last_error: string | null;
  label: string | null;
  notes: string | null;
  created_at: string;
}

interface ChatRow {
  account_id: string;
  telegram_id: string;
  kind: ChatKind;
  title: string;
  username: string | null;
  member_count: number | null;
  role: MemberRole;
  is_archived: number;
  is_muted: number;
  photo_local_path: string | null;
  upgraded_from_basic_group_id: string | null;
  updated_at: string;
}

interface ContactRow {
  account_id: string;
  telegram_id: string;
  first_name: string;
  last_name: string;
  username: string | null;
  phone_number: string | null;
  is_deleted: number;
  is_mutual_contact: number;
  photo_local_path: string | null;
  updated_at: string;
}

export type PhotoUrlBuilder = (localPath: string | null) => string | null;

export interface ChatUpsertInput {
  accountId: string;
  telegramId: string;
  kind: ChatKind;
  title: string;
  username: string | null;
  memberCount: number | null;
  role: MemberRole;
  isArchived: boolean;
  isMuted?: boolean;
  photoLocalPath: string | null;
  upgradedFromBasicGroupId: string | null;
  updatedAt: string;
}

export interface ContactUpsertInput {
  accountId: string;
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string | null;
  phoneNumber: string | null;
  isDeleted: boolean;
  isMutualContact: boolean;
  photoLocalPath: string | null;
  updatedAt: string;
}

export class AppDatabase {
  private readonly db: Database.Database;
  private readonly photoUrlBuilder: PhotoUrlBuilder;

  private readonly stmtListAccounts: Database.Statement;
  private readonly stmtGetAccountById: Database.Statement;
  private readonly stmtGetAccountByTelegramId: Database.Statement;
  private readonly stmtUpsertAccount: Database.Statement;
  private readonly stmtUpdateAccountStatus: Database.Statement;
  private readonly stmtUpdateAccountSyncTime: Database.Statement;
  private readonly stmtUpdateAccountName: Database.Statement;
  private readonly stmtUpdateAccountMeta: Database.Statement;
  private readonly stmtDeleteAccount: Database.Statement;
  private readonly stmtDeleteChatsByAccount: Database.Statement;
  private readonly stmtDeleteChat: Database.Statement;
  private readonly stmtUpsertChat: Database.Statement;
  private readonly stmtUpdateChatMemberCount: Database.Statement;
  private readonly stmtUpdateChatArchived: Database.Statement;
  private readonly stmtUpdateChatMuted: Database.Statement;
  private readonly stmtDeleteContactsByAccount: Database.Statement;
  private readonly stmtUpsertContact: Database.Statement;
  private readonly stmtGetSetting: Database.Statement;
  private readonly stmtSetSetting: Database.Statement;

  constructor(dbPath: string, photoUrlBuilder: PhotoUrlBuilder = () => null) {
    this.photoUrlBuilder = photoUrlBuilder;
    this.db = new Database(dbPath);
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('busy_timeout = 5000');

    this.runMigrations();

    this.stmtListAccounts = this.db.prepare(
      'SELECT * FROM accounts ORDER BY created_at ASC',
    );
    this.stmtGetAccountById = this.db.prepare(
      'SELECT * FROM accounts WHERE id = ?',
    );
    this.stmtGetAccountByTelegramId = this.db.prepare(
      'SELECT * FROM accounts WHERE telegram_id = ?',
    );
    this.stmtUpsertAccount = this.db.prepare(`
      INSERT INTO accounts (
        id, telegram_id, first_name, last_name, username, phone_number,
        photo_local_path, status, connection_state, last_synced_at, last_error, created_at
      ) VALUES (
        @id, @telegram_id, @first_name, @last_name, @username, @phone_number,
        @photo_local_path, @status, @connection_state, @last_synced_at, @last_error, @created_at
      )
      ON CONFLICT(id) DO UPDATE SET
        telegram_id = excluded.telegram_id,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        username = excluded.username,
        phone_number = excluded.phone_number,
        photo_local_path = excluded.photo_local_path,
        status = excluded.status,
        connection_state = excluded.connection_state,
        last_error = excluded.last_error
    `);
    this.stmtUpdateAccountStatus = this.db.prepare(`
      UPDATE accounts
      SET status = @status, connection_state = @connection_state, last_error = @last_error
      WHERE id = @id
    `);
    this.stmtUpdateAccountSyncTime = this.db.prepare(
      'UPDATE accounts SET last_synced_at = @last_synced_at WHERE id = @id',
    );
    this.stmtUpdateAccountName = this.db.prepare(
      'UPDATE accounts SET first_name = @first_name, last_name = @last_name WHERE id = @id',
    );
    this.stmtUpdateAccountMeta = this.db.prepare(
      'UPDATE accounts SET label = @label, notes = @notes WHERE id = @id',
    );
    this.stmtDeleteAccount = this.db.prepare('DELETE FROM accounts WHERE id = ?');

    this.stmtDeleteChatsByAccount = this.db.prepare(
      'DELETE FROM chats WHERE account_id = ?',
    );
    this.stmtDeleteChat = this.db.prepare(
      'DELETE FROM chats WHERE account_id = ? AND telegram_id = ?',
    );
    this.stmtUpsertChat = this.db.prepare(`
      INSERT INTO chats (
        account_id, telegram_id, kind, title, username, member_count, role,
        is_archived, is_muted, photo_local_path, upgraded_from_basic_group_id, updated_at
      ) VALUES (
        @account_id, @telegram_id, @kind, @title, @username, @member_count, @role,
        @is_archived, @is_muted, @photo_local_path, @upgraded_from_basic_group_id, @updated_at
      )
      ON CONFLICT(account_id, telegram_id) DO UPDATE SET
        kind = excluded.kind,
        title = excluded.title,
        username = excluded.username,
        member_count = COALESCE(excluded.member_count, chats.member_count),
        role = excluded.role,
        is_archived = excluded.is_archived,
        is_muted = excluded.is_muted,
        photo_local_path = COALESCE(excluded.photo_local_path, chats.photo_local_path),
        upgraded_from_basic_group_id = excluded.upgraded_from_basic_group_id,
        updated_at = excluded.updated_at
    `);
    this.stmtUpdateChatMemberCount = this.db.prepare(`
      UPDATE chats
      SET member_count = @member_count, updated_at = @updated_at
      WHERE account_id = @account_id AND telegram_id = @telegram_id
    `);
    this.stmtUpdateChatArchived = this.db.prepare(`
      UPDATE chats
      SET is_archived = @is_archived, updated_at = @updated_at
      WHERE account_id = @account_id AND telegram_id = @telegram_id
    `);
    this.stmtUpdateChatMuted = this.db.prepare(`
      UPDATE chats
      SET is_muted = @is_muted, updated_at = @updated_at
      WHERE account_id = @account_id AND telegram_id = @telegram_id
    `);

    this.stmtDeleteContactsByAccount = this.db.prepare(
      'DELETE FROM contacts WHERE account_id = ?',
    );
    this.stmtUpsertContact = this.db.prepare(`
      INSERT INTO contacts (
        account_id, telegram_id, first_name, last_name, username, phone_number,
        is_deleted, is_mutual_contact, photo_local_path, updated_at
      ) VALUES (
        @account_id, @telegram_id, @first_name, @last_name, @username, @phone_number,
        @is_deleted, @is_mutual_contact, @photo_local_path, @updated_at
      )
      ON CONFLICT(account_id, telegram_id) DO UPDATE SET
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        username = excluded.username,
        phone_number = excluded.phone_number,
        is_deleted = excluded.is_deleted,
        is_mutual_contact = excluded.is_mutual_contact,
        photo_local_path = COALESCE(excluded.photo_local_path, contacts.photo_local_path),
        updated_at = excluded.updated_at
    `);

    this.stmtGetSetting = this.db.prepare('SELECT value FROM settings WHERE key = ?');
    this.stmtSetSetting = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (@key, @value, @updated_at)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `);
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db
      .prepare('SELECT version FROM schema_version')
      .all() as Array<{ version: number }>;
    const applied = new Set<number>(appliedRows.map((row) => row.version));

    const insertVersion = this.db.prepare(
      'INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)',
    );

    const applyTx = this.db.transaction((migration: Migration) => {
      this.db.exec(migration.sql);
      insertVersion.run(migration.version, migration.name, new Date().toISOString());
    });

    for (const migration of MIGRATIONS) {
      if (!applied.has(migration.version)) {
        applyTx(migration);
      }
    }
  }

  getSchemaVersion(): number {
    const row = this.db
      .prepare('SELECT MAX(version) AS version FROM schema_version')
      .get() as { version: number | null };
    return row.version ?? 0;
  }

  listAccounts(selectedAccountId: string | null = null): AccountRecord[] {
    const rows = this.stmtListAccounts.all() as AccountRow[];
    return rows.map((row) => this.mapAccount(row, selectedAccountId));
  }

  getAccountById(id: string, selectedAccountId: string | null = null): AccountRecord | null {
    const row = this.stmtGetAccountById.get(id) as AccountRow | undefined;
    return row ? this.mapAccount(row, selectedAccountId) : null;
  }

  getAccountByTelegramId(telegramId: string, selectedAccountId: string | null = null): AccountRecord | null {
    const row = this.stmtGetAccountByTelegramId.get(telegramId) as AccountRow | undefined;
    return row ? this.mapAccount(row, selectedAccountId) : null;
  }

  upsertAccount(account: {
    id: string;
    telegramId: string;
    firstName: string;
    lastName: string;
    username: string | null;
    phoneNumber: string | null;
    photoLocalPath: string | null;
    status: AccountStatus;
    connectionState: ConnectionStateLabel;
    lastSyncedAt: string | null;
    lastError: string | null;
    createdAt: string;
  }): void {
    this.stmtUpsertAccount.run({
      id: account.id,
      telegram_id: account.telegramId,
      first_name: account.firstName,
      last_name: account.lastName,
      username: account.username,
      phone_number: account.phoneNumber,
      photo_local_path: account.photoLocalPath,
      status: account.status,
      connection_state: account.connectionState,
      last_synced_at: account.lastSyncedAt,
      last_error: account.lastError,
      created_at: account.createdAt,
    });
  }

  updateAccountStatus(
    id: string,
    status: AccountStatus,
    connectionState: ConnectionStateLabel,
    lastError: string | null,
  ): void {
    this.stmtUpdateAccountStatus.run({
      id,
      status,
      connection_state: connectionState,
      last_error: lastError,
    });
  }

  updateAccountSyncTime(id: string, isoTimestamp: string): void {
    this.stmtUpdateAccountSyncTime.run({ id, last_synced_at: isoTimestamp });
  }

  updateAccountName(id: string, firstName: string, lastName: string): void {
    this.stmtUpdateAccountName.run({ id, first_name: firstName, last_name: lastName });
  }

  updateAccountMeta(id: string, label: string | null, notes: string | null): void {
    this.stmtUpdateAccountMeta.run({
      id,
      label: label && label.trim().length > 0 ? label.trim() : null,
      notes: notes && notes.trim().length > 0 ? notes.trim() : null,
    });
  }

  deleteAccountCascade(accountId: string): boolean {
    const info = this.stmtDeleteAccount.run(accountId);
    return info.changes > 0;
  }

  deleteChat(accountId: string, telegramId: string): boolean {
    const info = this.stmtDeleteChat.run(accountId, telegramId);
    return info.changes > 0;
  }

  replaceChatsForAccount(accountId: string, chats: ReadonlyArray<ChatUpsertInput>): void {
    const tx = this.db.transaction((rows: ReadonlyArray<ChatUpsertInput>) => {
      this.stmtDeleteChatsByAccount.run(accountId);
      for (const chat of rows) {
        this.stmtUpsertChat.run({
          account_id: accountId,
          telegram_id: chat.telegramId,
          kind: chat.kind,
          title: chat.title,
          username: chat.username,
          member_count: chat.memberCount,
          role: chat.role,
          is_archived: chat.isArchived ? 1 : 0,
          is_muted: chat.isMuted ? 1 : 0,
          photo_local_path: chat.photoLocalPath,
          upgraded_from_basic_group_id: chat.upgradedFromBasicGroupId,
          updated_at: chat.updatedAt,
        });
      }
    });
    tx(chats);
  }

  upsertChat(chat: ChatUpsertInput): void {
    this.stmtUpsertChat.run({
      account_id: chat.accountId,
      telegram_id: chat.telegramId,
      kind: chat.kind,
      title: chat.title,
      username: chat.username,
      member_count: chat.memberCount,
      role: chat.role,
      is_archived: chat.isArchived ? 1 : 0,
      is_muted: chat.isMuted ? 1 : 0,
      photo_local_path: chat.photoLocalPath,
      upgraded_from_basic_group_id: chat.upgradedFromBasicGroupId,
      updated_at: chat.updatedAt,
    });
  }

  updateChatMemberCount(accountId: string, telegramId: string, memberCount: number | null): void {
    this.stmtUpdateChatMemberCount.run({
      account_id: accountId,
      telegram_id: telegramId,
      member_count: memberCount,
      updated_at: new Date().toISOString(),
    });
  }

  updateChatArchived(accountId: string, telegramId: string, isArchived: boolean): void {
    this.stmtUpdateChatArchived.run({
      account_id: accountId,
      telegram_id: telegramId,
      is_archived: isArchived ? 1 : 0,
      updated_at: new Date().toISOString(),
    });
  }

  updateChatMuted(accountId: string, telegramId: string, isMuted: boolean): void {
    this.stmtUpdateChatMuted.run({
      account_id: accountId,
      telegram_id: telegramId,
      is_muted: isMuted ? 1 : 0,
      updated_at: new Date().toISOString(),
    });
  }

  listChats(options: {
    scope: 'selected' | 'all';
    accountId: string | null;
    category?: 'channels' | 'groups';
    dedupe?: boolean;
  }): ChatRecord[] {
    if (options.scope === 'selected' && !options.accountId) {
      return [];
    }

    const conditions: string[] = [];
    const params: Record<string, string> = {};

    if (options.scope === 'selected' && options.accountId) {
      conditions.push('account_id = @account_id');
      params.account_id = options.accountId;
    }

    if (options.category === 'channels') {
      conditions.push("kind = 'channel'");
    } else if (options.category === 'groups') {
      conditions.push("kind IN ('basic_group', 'supergroup')");
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM chats ${whereClause} ORDER BY title COLLATE NOCASE ASC`)
      .all(params) as ChatRow[];

    const shouldDedupe = options.scope === 'all' && options.dedupe !== false;
    if (shouldDedupe) {
      const seen = new Set<string>();
      const unique: ChatRecord[] = [];
      for (const row of rows) {
        if (seen.has(row.telegram_id)) {
          continue;
        }
        seen.add(row.telegram_id);
        unique.push(this.mapChat(row));
      }
      return unique;
    }

    return rows.map((row) => this.mapChat(row));
  }

  replaceContactsForAccount(accountId: string, contacts: ReadonlyArray<ContactUpsertInput>): void {
    const tx = this.db.transaction((rows: ReadonlyArray<ContactUpsertInput>) => {
      this.stmtDeleteContactsByAccount.run(accountId);
      for (const contact of rows) {
        this.stmtUpsertContact.run({
          account_id: accountId,
          telegram_id: contact.telegramId,
          first_name: contact.firstName,
          last_name: contact.lastName,
          username: contact.username,
          phone_number: contact.phoneNumber,
          is_deleted: contact.isDeleted ? 1 : 0,
          is_mutual_contact: contact.isMutualContact ? 1 : 0,
          photo_local_path: contact.photoLocalPath,
          updated_at: contact.updatedAt,
        });
      }
    });
    tx(contacts);
  }

  listContacts(options: { scope: 'selected' | 'all'; accountId: string | null }): ContactRecord[] {
    if (options.scope === 'selected' && !options.accountId) {
      return [];
    }

    const rows =
      options.scope === 'selected' && options.accountId
        ? (this.db
            .prepare(
              'SELECT * FROM contacts WHERE account_id = ? ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC',
            )
            .all(options.accountId) as ContactRow[])
        : (this.db
            .prepare(
              'SELECT * FROM contacts ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC',
            )
            .all() as ContactRow[]);

    if (options.scope === 'all') {
      const seen = new Set<string>();
      const unique: ContactRecord[] = [];
      for (const row of rows) {
        if (seen.has(row.telegram_id)) {
          continue;
        }
        seen.add(row.telegram_id);
        unique.push(this.mapContact(row));
      }
      return unique;
    }

    return rows.map((row) => this.mapContact(row));
  }

  getSetting(key: string): string | null {
    const row = this.stmtGetSetting.get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setSetting(key: string, value: string): void {
    this.stmtSetSetting.run({
      key,
      value,
      updated_at: new Date().toISOString(),
    });
  }

  getTheme(): ThemeMode {
    return this.getSetting('theme') === 'light' ? 'light' : 'dark';
  }

  setTheme(theme: ThemeMode): void {
    this.setSetting('theme', theme);
  }

  getSelectedAccountId(): string | null {
    return this.getSetting('selected_account_id');
  }

  setSelectedAccountId(accountId: string | null): void {
    if (accountId === null) {
      this.db.prepare('DELETE FROM settings WHERE key = ?').run('selected_account_id');
      return;
    }
    this.setSetting('selected_account_id', accountId);
  }

  deleteAllData(): void {
    const tx = this.db.transaction(() => {
      this.db.exec('DELETE FROM chats; DELETE FROM contacts; DELETE FROM accounts; DELETE FROM settings;');
    });
    tx();
  }

  close(): void {
    this.db.close();
  }

  private mapAccount(row: AccountRow, selectedAccountId: string | null): AccountRecord {
    return {
      id: row.id,
      telegramId: row.telegram_id,
      firstName: row.first_name,
      lastName: row.last_name,
      username: row.username,
      phoneNumber: row.phone_number,
      photoLocalPath: row.photo_local_path,
      photoUrl: this.photoUrlBuilder(row.photo_local_path),
      status: row.status,
      connectionState: row.connection_state,
      lastSyncedAt: row.last_synced_at,
      lastError: row.last_error,
      isActive: selectedAccountId !== null && row.id === selectedAccountId,
      label: row.label ?? null,
      notes: row.notes ?? null,
      createdAt: row.created_at,
    };
  }

  private mapChat(row: ChatRow): ChatRecord {
    return {
      accountId: row.account_id,
      telegramId: row.telegram_id,
      kind: row.kind,
      title: row.title,
      username: row.username,
      memberCount: row.member_count,
      role: row.role,
      isArchived: row.is_archived === 1,
      isMuted: row.is_muted === 1,
      photoUrl: this.photoUrlBuilder(row.photo_local_path),
      upgradedFromBasicGroupId: row.upgraded_from_basic_group_id,
      updatedAt: row.updated_at,
    };
  }

  private mapContact(row: ContactRow): ContactRecord {
    return {
      accountId: row.account_id,
      telegramId: row.telegram_id,
      firstName: row.first_name,
      lastName: row.last_name,
      username: row.username,
      phoneNumber: row.phone_number,
      isDeleted: row.is_deleted === 1,
      isMutualContact: row.is_mutual_contact === 1,
      photoUrl: this.photoUrlBuilder(row.photo_local_path),
      updatedAt: row.updated_at,
    };
  }
}
