import os from 'node:os';
import path from 'node:path';
import { BrowserWindow, app, net, session } from 'electron';
import { AppDatabase } from '../database';
import { IPC_CHANNELS } from '../shared/ipc';
import type { AppEventPayload } from '../shared/types';
import { configureTdlib, createRealTdClient } from '../telegram/loader';
import { TelegramAccountManager } from '../telegram/manager';
import { CredentialStore } from './credentials';
import { buildSettingsSnapshot, registerIpcHandlers } from './ipc-handlers';
import { initLogger, logger } from './logger';
import { buildTgFileUrl, mountTgFileProtocolHandler, registerTgFileScheme } from './protocol';

registerTgFileScheme();

const isSmokeTest = process.argv.includes('--smoke-test');

const STRICT_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: tgfile:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

let mainWindow: BrowserWindow | null = null;
let appDb: AppDatabase | null = null;
let accountManager: TelegramAccountManager | null = null;
let shuttingDown = false;

function broadcast(event: AppEventPayload): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(IPC_CHANNELS.eventPush, event);
  }
}

async function runSmokeTest(): Promise<number> {
  try {
    initLogger();
    const tdInfo = configureTdlib(app.isPackaged, 0);
    const tempDb = new AppDatabase(':memory:');
    const schemaVersion = tempDb.getSchemaVersion();
    tempDb.close();

    const client = createRealTdClient();
    const authState = await client.invoke({ _: 'getAuthorizationState' });
    await client.close();

    if (authState._ !== 'authorizationStateWaitTdlibParameters') {
      logger.error(`Smoke test received unexpected TDLib auth state: ${authState._}`);
      return 1;
    }

    process.stdout.write(
      `SMOKE_TEST_OK tdlib=${tdInfo.version} schema=${schemaVersion} state=${authState._}\n`,
    );
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`SMOKE_TEST_FAILED ${message}\n`);
    return 1;
  }
}

function createMainWindow(): BrowserWindow {
  const preloadPath = path.join(__dirname, '..', 'preload', 'index.js');

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Telegram Account Manager',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.on('preload-error', (_event, failedPreloadPath, error) => {
    logger.error(`Preload script failed (${failedPreloadPath}):`, error);
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedPrefix = app.isPackaged ? 'file://' : 'http://localhost:3000';
    if (!targetUrl.startsWith(allowedPrefix)) {
      event.preventDefault();
    }
  });

  if (process.env.ELECTRON_DEV_URL) {
    void win.loadURL(process.env.ELECTRON_DEV_URL);
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }

  return win;
}

function applyContentSecurityPolicy(): void {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [STRICT_CSP],
      },
    });
  });
}

async function bootstrapApp(): Promise<void> {
  initLogger();
  if (isSmokeTest) {
    const exitCode = await runSmokeTest();
    app.exit(exitCode);
    return;
  }

  const userDataDir = app.getPath('userData');
  const accountsRootDir = path.join(userDataDir, 'accounts');
  const dbPath = path.join(userDataDir, 'telegram-account-manager.sqlite');

  mountTgFileProtocolHandler(accountsRootDir);
  applyContentSecurityPolicy();

  const tdInfo = configureTdlib(app.isPackaged, 1);
  logger.info(`Loaded TDLib ${tdInfo.version} from ${path.basename(tdInfo.tdjsonPath)}`);

  const db = new AppDatabase(dbPath, (localPath) => buildTgFileUrl(accountsRootDir, localPath));
  const credentials = new CredentialStore(userDataDir);

  const manager = new TelegramAccountManager(
    accountsRootDir,
    db,
    credentials,
    createRealTdClient,
    {
      onAuthFlowChanged: (payload) => broadcast({ type: 'auth-flow', payload }),
      onAccountsChanged: (payload) => broadcast({ type: 'accounts-updated', payload }),
      onSyncProgress: (payload) => broadcast({ type: 'sync-progress', payload }),
      onDataUpdated: (accountId) => broadcast({ type: 'data-updated', payload: { accountId } }),
      onBulkJobChanged: (payload) => broadcast({ type: 'bulk-job', payload }),
      onLog: (level, msg) => logger[level](msg),
      appVersion: app.getVersion(),
      deviceModel: `${os.platform()} ${os.arch()}`,
      systemVersion: os.release(),
      systemLanguageCode: app.getLocale() || 'en',
    },
  );
  manager.setOnlineStatus(net.isOnline());

  appDb = db;
  accountManager = manager;

  const ipcDeps = {
    db,
    credentials,
    manager,
    userDataDir,
    appVersion: app.getVersion(),
    broadcastSettings: (snapshot: ReturnType<typeof buildSettingsSnapshot>) => {
      broadcast({ type: 'settings-updated', payload: snapshot });
    },
  };
  registerIpcHandlers(ipcDeps);

  mainWindow = createMainWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // Reconnect saved accounts automatically without asking for a new code.
  void manager.reconnectSavedAccounts();
}

const gotSingleInstanceLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  void app.whenReady().then(() => bootstrapApp());

  app.on('before-quit', (event) => {
    if (shuttingDown || isSmokeTest) {
      return;
    }
    if (!accountManager) {
      return;
    }
    event.preventDefault();
    shuttingDown = true;
    void accountManager
      .closeAll(5000)
      .catch((err: unknown) => {
        logger.error('Error closing TDLib clients on shutdown', err);
      })
      .finally(() => {
        appDb?.close();
        app.quit();
      });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
