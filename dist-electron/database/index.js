"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppDatabase = void 0;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const MIGRATIONS = [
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
class AppDatabase {
    db;
    photoUrlBuilder;
    stmtListAccounts;
    stmtGetAccountById;
    stmtGetAccountByTelegramId;
    stmtUpsertAccount;
    stmtUpdateAccountStatus;
    stmtUpdateAccountSyncTime;
    stmtUpdateAccountName;
    stmtUpdateAccountMeta;
    stmtDeleteAccount;
    stmtDeleteChatsByAccount;
    stmtDeleteChat;
    stmtUpsertChat;
    stmtUpdateChatMemberCount;
    stmtUpdateChatArchived;
    stmtUpdateChatMuted;
    stmtDeleteContactsByAccount;
    stmtUpsertContact;
    stmtGetSetting;
    stmtSetSetting;
    constructor(dbPath, photoUrlBuilder = () => null) {
        this.photoUrlBuilder = photoUrlBuilder;
        this.db = new better_sqlite3_1.default(dbPath);
        this.db.pragma('foreign_keys = ON');
        this.db.pragma('journal_mode = WAL');
        this.db.pragma('busy_timeout = 5000');
        this.runMigrations();
        this.stmtListAccounts = this.db.prepare('SELECT * FROM accounts ORDER BY created_at ASC');
        this.stmtGetAccountById = this.db.prepare('SELECT * FROM accounts WHERE id = ?');
        this.stmtGetAccountByTelegramId = this.db.prepare('SELECT * FROM accounts WHERE telegram_id = ?');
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
        this.stmtUpdateAccountSyncTime = this.db.prepare('UPDATE accounts SET last_synced_at = @last_synced_at WHERE id = @id');
        this.stmtUpdateAccountName = this.db.prepare('UPDATE accounts SET first_name = @first_name, last_name = @last_name WHERE id = @id');
        this.stmtUpdateAccountMeta = this.db.prepare('UPDATE accounts SET label = @label, notes = @notes WHERE id = @id');
        this.stmtDeleteAccount = this.db.prepare('DELETE FROM accounts WHERE id = ?');
        this.stmtDeleteChatsByAccount = this.db.prepare('DELETE FROM chats WHERE account_id = ?');
        this.stmtDeleteChat = this.db.prepare('DELETE FROM chats WHERE account_id = ? AND telegram_id = ?');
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
        this.stmtDeleteContactsByAccount = this.db.prepare('DELETE FROM contacts WHERE account_id = ?');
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
    runMigrations() {
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_version (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
        const appliedRows = this.db
            .prepare('SELECT version FROM schema_version')
            .all();
        const applied = new Set(appliedRows.map((row) => row.version));
        const insertVersion = this.db.prepare('INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)');
        const applyTx = this.db.transaction((migration) => {
            this.db.exec(migration.sql);
            insertVersion.run(migration.version, migration.name, new Date().toISOString());
        });
        for (const migration of MIGRATIONS) {
            if (!applied.has(migration.version)) {
                applyTx(migration);
            }
        }
    }
    getSchemaVersion() {
        const row = this.db
            .prepare('SELECT MAX(version) AS version FROM schema_version')
            .get();
        return row.version ?? 0;
    }
    listAccounts(selectedAccountId = null) {
        const rows = this.stmtListAccounts.all();
        return rows.map((row) => this.mapAccount(row, selectedAccountId));
    }
    getAccountById(id, selectedAccountId = null) {
        const row = this.stmtGetAccountById.get(id);
        return row ? this.mapAccount(row, selectedAccountId) : null;
    }
    getAccountByTelegramId(telegramId, selectedAccountId = null) {
        const row = this.stmtGetAccountByTelegramId.get(telegramId);
        return row ? this.mapAccount(row, selectedAccountId) : null;
    }
    upsertAccount(account) {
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
    updateAccountStatus(id, status, connectionState, lastError) {
        this.stmtUpdateAccountStatus.run({
            id,
            status,
            connection_state: connectionState,
            last_error: lastError,
        });
    }
    updateAccountSyncTime(id, isoTimestamp) {
        this.stmtUpdateAccountSyncTime.run({ id, last_synced_at: isoTimestamp });
    }
    updateAccountName(id, firstName, lastName) {
        this.stmtUpdateAccountName.run({ id, first_name: firstName, last_name: lastName });
    }
    updateAccountMeta(id, label, notes) {
        this.stmtUpdateAccountMeta.run({
            id,
            label: label && label.trim().length > 0 ? label.trim() : null,
            notes: notes && notes.trim().length > 0 ? notes.trim() : null,
        });
    }
    deleteAccountCascade(accountId) {
        const info = this.stmtDeleteAccount.run(accountId);
        return info.changes > 0;
    }
    deleteChat(accountId, telegramId) {
        const info = this.stmtDeleteChat.run(accountId, telegramId);
        return info.changes > 0;
    }
    replaceChatsForAccount(accountId, chats) {
        const tx = this.db.transaction((rows) => {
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
    upsertChat(chat) {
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
    updateChatMemberCount(accountId, telegramId, memberCount) {
        this.stmtUpdateChatMemberCount.run({
            account_id: accountId,
            telegram_id: telegramId,
            member_count: memberCount,
            updated_at: new Date().toISOString(),
        });
    }
    updateChatArchived(accountId, telegramId, isArchived) {
        this.stmtUpdateChatArchived.run({
            account_id: accountId,
            telegram_id: telegramId,
            is_archived: isArchived ? 1 : 0,
            updated_at: new Date().toISOString(),
        });
    }
    updateChatMuted(accountId, telegramId, isMuted) {
        this.stmtUpdateChatMuted.run({
            account_id: accountId,
            telegram_id: telegramId,
            is_muted: isMuted ? 1 : 0,
            updated_at: new Date().toISOString(),
        });
    }
    listChats(options) {
        if (options.scope === 'selected' && !options.accountId) {
            return [];
        }
        const conditions = [];
        const params = {};
        if (options.scope === 'selected' && options.accountId) {
            conditions.push('account_id = @account_id');
            params.account_id = options.accountId;
        }
        if (options.category === 'channels') {
            conditions.push("kind = 'channel'");
        }
        else if (options.category === 'groups') {
            conditions.push("kind IN ('basic_group', 'supergroup')");
        }
        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = this.db
            .prepare(`SELECT * FROM chats ${whereClause} ORDER BY title COLLATE NOCASE ASC`)
            .all(params);
        const shouldDedupe = options.scope === 'all' && options.dedupe !== false;
        if (shouldDedupe) {
            const seen = new Set();
            const unique = [];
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
    replaceContactsForAccount(accountId, contacts) {
        const tx = this.db.transaction((rows) => {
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
    listContacts(options) {
        if (options.scope === 'selected' && !options.accountId) {
            return [];
        }
        const rows = options.scope === 'selected' && options.accountId
            ? this.db
                .prepare('SELECT * FROM contacts WHERE account_id = ? ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC')
                .all(options.accountId)
            : this.db
                .prepare('SELECT * FROM contacts ORDER BY first_name COLLATE NOCASE ASC, last_name COLLATE NOCASE ASC')
                .all();
        if (options.scope === 'all') {
            const seen = new Set();
            const unique = [];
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
    getSetting(key) {
        const row = this.stmtGetSetting.get(key);
        return row ? row.value : null;
    }
    setSetting(key, value) {
        this.stmtSetSetting.run({
            key,
            value,
            updated_at: new Date().toISOString(),
        });
    }
    getTheme() {
        return this.getSetting('theme') === 'light' ? 'light' : 'dark';
    }
    setTheme(theme) {
        this.setSetting('theme', theme);
    }
    getSelectedAccountId() {
        return this.getSetting('selected_account_id');
    }
    setSelectedAccountId(accountId) {
        if (accountId === null) {
            this.db.prepare('DELETE FROM settings WHERE key = ?').run('selected_account_id');
            return;
        }
        this.setSetting('selected_account_id', accountId);
    }
    deleteAllData() {
        const tx = this.db.transaction(() => {
            this.db.exec('DELETE FROM chats; DELETE FROM contacts; DELETE FROM accounts; DELETE FROM settings;');
        });
        tx();
    }
    close() {
        this.db.close();
    }
    mapAccount(row, selectedAccountId) {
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
    mapChat(row) {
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
    mapContact(row) {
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
exports.AppDatabase = AppDatabase;
//# sourceMappingURL=index.js.map