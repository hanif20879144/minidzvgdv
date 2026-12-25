import fs from 'node:fs';
import path from 'node:path';
import { dialog, ipcMain, net, shell } from 'electron';
import type { z } from 'zod';
import { computeDashboardCounts } from '../shared/domain';
import {
  IPC_CHANNELS,
  authCodeSchema,
  bulkAccountsSchema,
  dashboardScopeSchema,
  deleteAllDataSchema,
  emailAddressSchema,
  emailCodeSchema,
  exportCsvSchema,
  listChatsSchema,
  listContactsSchema,
  logoutAccountSchema,
  passwordSchema,
  phoneNumberSchema,
  resolveJoinTargetSchema,
  saveCredentialsSchema,
  selectAccountSchema,
  setThemeSchema,
  startBulkArchiveSchema,
  startBulkEditProfileSchema,
  startBulkJoinSchema,
  startBulkLeaveSchema,
  startBulkMuteSchema,
  updateAccountMetaSchema,
  type AppBootstrapState,
} from '../shared/ipc';
import type { ApiResult, AppSettingsSnapshot } from '../shared/types';
import type { AppDatabase } from '../database';
import { EncryptionUnavailableError, type CredentialStore } from './credentials';
import { getLoadedTdlibVersion } from '../telegram/loader';
import type { TelegramAccountManager } from '../telegram/manager';
import { logger } from './logger';

export interface IpcDependencies {
  db: AppDatabase;
  credentials: CredentialStore;
  manager: TelegramAccountManager;
  userDataDir: string;
  appVersion: string;
  broadcastSettings: (snapshot: AppSettingsSnapshot) => void;
}

function fail(errorCode: string, message: string): ApiResult<never> {
  return { ok: false, errorCode, message };
}

function parseOrFail<T>(schema: z.ZodType<T>, raw: unknown): ApiResult<T> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return fail('VALIDATION_ERROR', firstIssue ? firstIssue.message : 'Invalid request payload.');
  }
  return { ok: true, data: parsed.data };
}

function buildSettingsSnapshot(deps: IpcDependencies): AppSettingsSnapshot {
  return {
    theme: deps.db.getTheme(),
    credentials: deps.credentials.getStatus(),
    selectedAccountId: deps.db.getSelectedAccountId(),
    dataDirectoryName: path.basename(deps.userDataDir),
    isOnline: net.isOnline(),
    version: deps.appVersion,
    tdlibVersion: getLoadedTdlibVersion(),
  };
}

function buildBootstrapState(deps: IpcDependencies): AppBootstrapState {
  const settings = buildSettingsSnapshot(deps);
  return {
    settings,
    accounts: deps.db.listAccounts(settings.selectedAccountId),
    authFlow: deps.manager.getAuthFlowSnapshot(),
    syncProgressByAccount: deps.manager.getSyncProgressMap(),
    bulkJob: deps.manager.getBulkJobSnapshot(),
  };
}

async function safeInvoke<T>(fn: () => Promise<T> | T): Promise<ApiResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof EncryptionUnavailableError) {
      return fail('ENCRYPTION_UNAVAILABLE', err.message);
    }
    const message = err instanceof Error ? err.message : String(err);
    logger.error(`IPC handler error: ${message}`);
    return fail('INTERNAL_ERROR', message);
  }
}

export function registerIpcHandlers(deps: IpcDependencies): void {
  ipcMain.handle(IPC_CHANNELS.getAppState, () => safeInvoke(() => buildBootstrapState(deps)));

  ipcMain.handle(IPC_CHANNELS.saveCredentials, (_evt, raw: unknown) => {
    const parsed = parseOrFail(saveCredentialsSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => {
      const status = deps.credentials.save(parsed.data.apiId, parsed.data.apiHash);
      deps.broadcastSettings(buildSettingsSnapshot(deps));
      return status;
    });
  });

  ipcMain.handle(IPC_CHANNELS.clearCredentials, () =>
    safeInvoke(() => {
      const status = deps.credentials.clear();
      deps.broadcastSettings(buildSettingsSnapshot(deps));
      return status;
    }),
  );

  ipcMain.handle(IPC_CHANNELS.startAddAccount, () =>
    safeInvoke(() => deps.manager.startAddAccount()),
  );

  ipcMain.handle(IPC_CHANNELS.submitPhoneNumber, (_evt, raw: unknown) => {
    const parsed = parseOrFail(phoneNumberSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.submitPhoneNumber(parsed.data.phoneNumber));
  });

  ipcMain.handle(IPC_CHANNELS.requestQrLogin, () =>
    safeInvoke(() => deps.manager.requestQrLogin()),
  );

  ipcMain.handle(IPC_CHANNELS.submitAuthCode, (_evt, raw: unknown) => {
    const parsed = parseOrFail(authCodeSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.submitAuthCode(parsed.data.code));
  });

  ipcMain.handle(IPC_CHANNELS.resendAuthCode, () =>
    safeInvoke(() => deps.manager.resendAuthCode()),
  );

  ipcMain.handle(IPC_CHANNELS.submitPassword, (_evt, raw: unknown) => {
    const parsed = parseOrFail(passwordSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.submitPassword(parsed.data.password));
  });

  ipcMain.handle(IPC_CHANNELS.submitEmailAddress, (_evt, raw: unknown) => {
    const parsed = parseOrFail(emailAddressSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.submitEmailAddress(parsed.data.emailAddress));
  });

  ipcMain.handle(IPC_CHANNELS.submitEmailCode, (_evt, raw: unknown) => {
    const parsed = parseOrFail(emailCodeSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.submitEmailCode(parsed.data.code));
  });

  ipcMain.handle(IPC_CHANNELS.cancelPendingLogin, () =>
    safeInvoke(async () => {
      await deps.manager.cancelPendingLogin();
      return null;
    }),
  );

  ipcMain.handle(IPC_CHANNELS.listAccounts, () =>
    safeInvoke(() => deps.db.listAccounts(deps.db.getSelectedAccountId())),
  );

  ipcMain.handle(IPC_CHANNELS.selectAccount, (_evt, raw: unknown) => {
    const parsed = parseOrFail(selectAccountSchema, raw);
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

  ipcMain.handle(IPC_CHANNELS.logoutAccount, (_evt, raw: unknown) => {
    const parsed = parseOrFail(logoutAccountSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(async () => {
      await deps.manager.logoutAccount(parsed.data.accountId);
      deps.broadcastSettings(buildSettingsSnapshot(deps));
      return null;
    });
  });

  ipcMain.handle(IPC_CHANNELS.reconnectAccount, (_evt, raw: unknown) => {
    const parsed = parseOrFail(selectAccountSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.reconnectSingleAccount(parsed.data.accountId));
  });

  ipcMain.handle(IPC_CHANNELS.syncAccount, (_evt, raw: unknown) => {
    const parsed = parseOrFail(selectAccountSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.syncAccount(parsed.data.accountId));
  });

  ipcMain.handle(IPC_CHANNELS.syncAllAccounts, () =>
    safeInvoke(() => deps.manager.syncAllAccounts()),
  );

  ipcMain.handle(IPC_CHANNELS.getDashboardCounts, (_evt, raw: unknown) => {
    const parsed = parseOrFail(dashboardScopeSchema, raw);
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
      return computeDashboardCounts(count, chats, contacts, parsed.data.scope);
    });
  });

  ipcMain.handle(IPC_CHANNELS.listChats, (_evt, raw: unknown) => {
    const parsed = parseOrFail(listChatsSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.db.listChats({
        scope: parsed.data.scope,
        accountId: parsed.data.accountId ?? deps.db.getSelectedAccountId(),
        category: parsed.data.category,
        dedupe: parsed.data.dedupe,
      }),
    );
  });

  ipcMain.handle(IPC_CHANNELS.listContacts, (_evt, raw: unknown) => {
    const parsed = parseOrFail(listContactsSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.db.listContacts({
        scope: parsed.data.scope,
        accountId: parsed.data.accountId ?? deps.db.getSelectedAccountId(),
      }),
    );
  });

  ipcMain.handle(IPC_CHANNELS.setTheme, (_evt, raw: unknown) => {
    const parsed = parseOrFail(setThemeSchema, raw);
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

  ipcMain.handle(IPC_CHANNELS.openDataFolder, () =>
    safeInvoke(async () => {
      const errorMessage = await shell.openPath(deps.userDataDir);
      if (errorMessage) {
        throw new Error(errorMessage);
      }
      return null;
    }),
  );

  ipcMain.handle(IPC_CHANNELS.deleteAllLocalData, (_evt, raw: unknown) => {
    const parsed = parseOrFail(deleteAllDataSchema, raw);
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

  ipcMain.handle(IPC_CHANNELS.resolveJoinTarget, (_evt, raw: unknown) => {
    const parsed = parseOrFail(resolveJoinTargetSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.manager.resolveJoinTarget(parsed.data.target, parsed.data.accountId),
    );
  });

  ipcMain.handle(IPC_CHANNELS.startBulkJoin, (_evt, raw: unknown) => {
    const parsed = parseOrFail(startBulkJoinSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.manager.startBulkJoin(
        parsed.data.target,
        parsed.data.accountIds,
        parsed.data.delaySeconds,
      ),
    );
  });

  ipcMain.handle(IPC_CHANNELS.startBulkLeave, (_evt, raw: unknown) => {
    const parsed = parseOrFail(startBulkLeaveSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.manager.startBulkLeave(parsed.data.targets, parsed.data.delaySeconds),
    );
  });

  ipcMain.handle(IPC_CHANNELS.startBulkArchive, (_evt, raw: unknown) => {
    const parsed = parseOrFail(startBulkArchiveSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.manager.startBulkArchive(parsed.data.targets, parsed.data.archived),
    );
  });

  ipcMain.handle(IPC_CHANNELS.startBulkMute, (_evt, raw: unknown) => {
    const parsed = parseOrFail(startBulkMuteSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() =>
      deps.manager.startBulkMute(parsed.data.targets, parsed.data.muted),
    );
  });

  ipcMain.handle(IPC_CHANNELS.startBulkEditProfile, (_evt, raw: unknown) => {
    const parsed = parseOrFail(startBulkEditProfileSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.startBulkEditProfile(parsed.data));
  });

  ipcMain.handle(IPC_CHANNELS.cancelBulkJob, () =>
    safeInvoke(() => {
      deps.manager.cancelBulkJob();
      return null;
    }),
  );

  ipcMain.handle(IPC_CHANNELS.updateAccountMeta, (_evt, raw: unknown) => {
    const parsed = parseOrFail(updateAccountMetaSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => {
      deps.db.updateAccountMeta(parsed.data.accountId, parsed.data.label, parsed.data.notes);
      const updated = deps.db.getAccountById(
        parsed.data.accountId,
        deps.db.getSelectedAccountId(),
      );
      if (!updated) {
        throw new Error('Account not found.');
      }
      return updated;
    });
  });

  ipcMain.handle(IPC_CHANNELS.bulkSyncAccounts, (_evt, raw: unknown) => {
    const parsed = parseOrFail(bulkAccountsSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.bulkSyncAccounts(parsed.data.accountIds));
  });

  ipcMain.handle(IPC_CHANNELS.bulkReconnectAccounts, (_evt, raw: unknown) => {
    const parsed = parseOrFail(bulkAccountsSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(() => deps.manager.bulkReconnectAccounts(parsed.data.accountIds));
  });

  ipcMain.handle(IPC_CHANNELS.exportCsv, (_evt, raw: unknown) => {
    const parsed = parseOrFail(exportCsvSchema, raw);
    if (!parsed.ok) {
      return parsed;
    }
    return safeInvoke(async () => {
      const result = await dialog.showSaveDialog({
        title: 'Export CSV',
        defaultPath: parsed.data.defaultFilename,
        filters: [{ name: 'CSV Files', extensions: ['csv'] }],
      });
      if (result.canceled || !result.filePath) {
        return { saved: false, fileName: null };
      }
      fs.writeFileSync(result.filePath, parsed.data.content, 'utf8');
      return { saved: true, fileName: path.basename(result.filePath) };
    });
  });
}

export { buildSettingsSnapshot };
