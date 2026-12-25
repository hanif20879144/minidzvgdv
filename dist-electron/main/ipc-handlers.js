"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerIpcHandlers = registerIpcHandlers;
exports.buildSettingsSnapshot = buildSettingsSnapshot;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const domain_1 = require("../shared/domain");
const ipc_1 = require("../shared/ipc");
const credentials_1 = require("./credentials");
const loader_1 = require("../telegram/loader");
const logger_1 = require("./logger");
function fail(errorCode, message) {
    return { ok: false, errorCode, message };
}
function parseOrFail(schema, raw) {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        return fail('VALIDATION_ERROR', firstIssue ? firstIssue.message : 'Invalid request payload.');
    }
    return { ok: true, data: parsed.data };
}
function buildSettingsSnapshot(deps) {
    return {
        theme: deps.db.getTheme(),
        credentials: deps.credentials.getStatus(),
        selectedAccountId: deps.db.getSelectedAccountId(),
        dataDirectoryName: node_path_1.default.basename(deps.userDataDir),
        isOnline: electron_1.net.isOnline(),
        version: deps.appVersion,
        tdlibVersion: (0, loader_1.getLoadedTdlibVersion)(),
    };
}
function buildBootstrapState(deps) {
    const settings = buildSettingsSnapshot(deps);
    return {
        settings,
        accounts: deps.db.listAccounts(settings.selectedAccountId),
        authFlow: deps.manager.getAuthFlowSnapshot(),
        syncProgressByAccount: deps.manager.getSyncProgressMap(),
        bulkJob: deps.manager.getBulkJobSnapshot(),
    };
}
async function safeInvoke(fn) {
    try {
        const data = await fn();
        return { ok: true, data };
    }
    catch (err) {
        if (err instanceof credentials_1.EncryptionUnavailableError) {
            return fail('ENCRYPTION_UNAVAILABLE', err.message);
        }
        const message = err instanceof Error ? err.message : String(err);
        logger_1.logger.error(`IPC handler error: ${message}`);
        return fail('INTERNAL_ERROR', message);
    }
}
function registerIpcHandlers(deps) {
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.getAppState, () => safeInvoke(() => buildBootstrapState(deps)));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.saveCredentials, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.saveCredentialsSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => {
            const status = deps.credentials.save(parsed.data.apiId, parsed.data.apiHash);
            deps.broadcastSettings(buildSettingsSnapshot(deps));
            return status;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.clearCredentials, () => safeInvoke(() => {
        const status = deps.credentials.clear();
        deps.broadcastSettings(buildSettingsSnapshot(deps));
        return status;
    }));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startAddAccount, () => safeInvoke(() => deps.manager.startAddAccount()));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.submitPhoneNumber, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.phoneNumberSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.submitPhoneNumber(parsed.data.phoneNumber));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.requestQrLogin, () => safeInvoke(() => deps.manager.requestQrLogin()));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.submitAuthCode, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.authCodeSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.submitAuthCode(parsed.data.code));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.resendAuthCode, () => safeInvoke(() => deps.manager.resendAuthCode()));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.submitPassword, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.passwordSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.submitPassword(parsed.data.password));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.submitEmailAddress, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.emailAddressSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.submitEmailAddress(parsed.data.emailAddress));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.submitEmailCode, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.emailCodeSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.submitEmailCode(parsed.data.code));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.cancelPendingLogin, () => safeInvoke(async () => {
        await deps.manager.cancelPendingLogin();
        return null;
    }));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.listAccounts, () => safeInvoke(() => deps.db.listAccounts(deps.db.getSelectedAccountId())));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.selectAccount, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.selectAccountSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => {
            const account = deps.db.getAccountById(parsed.data.accountId);
            if (!account) {
                throw new Error('Selected account no longer exists.');
            }
            deps.db.setSelectedAccountId(account.id);
            const snapshot = buildSettingsSnapshot(deps);
            deps.broadcastSettings(snapshot);
            return snapshot;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.logoutAccount, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.logoutAccountSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(async () => {
            await deps.manager.logoutAccount(parsed.data.accountId);
            deps.broadcastSettings(buildSettingsSnapshot(deps));
            return null;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.reconnectAccount, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.selectAccountSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.reconnectSingleAccount(parsed.data.accountId));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.syncAccount, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.selectAccountSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.syncAccount(parsed.data.accountId));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.syncAllAccounts, () => safeInvoke(() => deps.manager.syncAllAccounts()));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.getDashboardCounts, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.dashboardScopeSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => {
            const accounts = deps.db.listAccounts(deps.db.getSelectedAccountId());
            const targetAccountId = parsed.data.accountId ?? deps.db.getSelectedAccountId();
            const chats = deps.db.listChats({
                scope: parsed.data.scope,
                accountId: targetAccountId,
            });
            const contacts = deps.db.listContacts({
                scope: parsed.data.scope,
                accountId: targetAccountId,
            });
            const count = parsed.data.scope === 'all' ? accounts.length : targetAccountId ? 1 : 0;
            return (0, domain_1.computeDashboardCounts)(count, chats, contacts, parsed.data.scope);
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.listChats, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.listChatsSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.db.listChats({
            scope: parsed.data.scope,
            accountId: parsed.data.accountId ?? deps.db.getSelectedAccountId(),
            category: parsed.data.category,
            dedupe: parsed.data.dedupe,
        }));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.listContacts, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.listContactsSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.db.listContacts({
            scope: parsed.data.scope,
            accountId: parsed.data.accountId ?? deps.db.getSelectedAccountId(),
        }));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.setTheme, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.setThemeSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => {
            deps.db.setTheme(parsed.data.theme);
            const snapshot = buildSettingsSnapshot(deps);
            deps.broadcastSettings(snapshot);
            return snapshot;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.openDataFolder, () => safeInvoke(async () => {
        const errorMessage = await electron_1.shell.openPath(deps.userDataDir);
        if (errorMessage) {
            throw new Error(errorMessage);
        }
        return null;
    }));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.deleteAllLocalData, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.deleteAllDataSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(async () => {
            await deps.manager.closeAll(4000);
            deps.manager.wipeAllAccountFolders();
            deps.db.deleteAllData();
            deps.credentials.clear();
            const next = buildBootstrapState(deps);
            deps.broadcastSettings(next.settings);
            return next;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.resolveJoinTarget, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.resolveJoinTargetSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.resolveJoinTarget(parsed.data.target, parsed.data.accountId));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startBulkJoin, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.startBulkJoinSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.startBulkJoin(parsed.data.target, parsed.data.accountIds, parsed.data.delaySeconds));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startBulkLeave, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.startBulkLeaveSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.startBulkLeave(parsed.data.targets, parsed.data.delaySeconds));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startBulkArchive, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.startBulkArchiveSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.startBulkArchive(parsed.data.targets, parsed.data.archived));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startBulkMute, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.startBulkMuteSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.startBulkMute(parsed.data.targets, parsed.data.muted));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.startBulkEditProfile, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.startBulkEditProfileSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.startBulkEditProfile(parsed.data));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.cancelBulkJob, () => safeInvoke(() => {
        deps.manager.cancelBulkJob();
        return null;
    }));
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.updateAccountMeta, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.updateAccountMetaSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => {
            deps.db.updateAccountMeta(parsed.data.accountId, parsed.data.label, parsed.data.notes);
            const updated = deps.db.getAccountById(parsed.data.accountId, deps.db.getSelectedAccountId());
            if (!updated) {
                throw new Error('Account not found.');
            }
            return updated;
        });
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.bulkSyncAccounts, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.bulkAccountsSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.bulkSyncAccounts(parsed.data.accountIds));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.bulkReconnectAccounts, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.bulkAccountsSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(() => deps.manager.bulkReconnectAccounts(parsed.data.accountIds));
    });
    electron_1.ipcMain.handle(ipc_1.IPC_CHANNELS.exportCsv, (_evt, raw) => {
        const parsed = parseOrFail(ipc_1.exportCsvSchema, raw);
        if (!parsed.ok) {
            return parsed;
        }
        return safeInvoke(async () => {
            const result = await electron_1.dialog.showSaveDialog({
                title: 'Export CSV',
                defaultPath: parsed.data.defaultFilename,
                filters: [{ name: 'CSV Files', extensions: ['csv'] }],
            });
            if (result.canceled || !result.filePath) {
                return { saved: false, fileName: null };
            }
            node_fs_1.default.writeFileSync(result.filePath, parsed.data.content, 'utf8');
            return { saved: true, fileName: node_path_1.default.basename(result.filePath) };
        });
    });
}
//# sourceMappingURL=ipc-handlers.js.map