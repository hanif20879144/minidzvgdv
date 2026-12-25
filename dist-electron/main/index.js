"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const database_1 = require("../database");
const ipc_1 = require("../shared/ipc");
const loader_1 = require("../telegram/loader");
const manager_1 = require("../telegram/manager");
const credentials_1 = require("./credentials");
const ipc_handlers_1 = require("./ipc-handlers");
const logger_1 = require("./logger");
const protocol_1 = require("./protocol");
(0, protocol_1.registerTgFileScheme)();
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
let mainWindow = null;
let appDb = null;
let accountManager = null;
let shuttingDown = false;
function broadcast(event) {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(ipc_1.IPC_CHANNELS.eventPush, event);
    }
}
async function runSmokeTest() {
    try {
        (0, logger_1.initLogger)();
        const tdInfo = (0, loader_1.configureTdlib)(electron_1.app.isPackaged, 0);
        const tempDb = new database_1.AppDatabase(':memory:');
        const schemaVersion = tempDb.getSchemaVersion();
        tempDb.close();
        const client = (0, loader_1.createRealTdClient)();
        const authState = await client.invoke({ _: 'getAuthorizationState' });
        await client.close();
        if (authState._ !== 'authorizationStateWaitTdlibParameters') {
            logger_1.logger.error(`Smoke test received unexpected TDLib auth state: ${authState._}`);
            return 1;
        }
        process.stdout.write(`SMOKE_TEST_OK tdlib=${tdInfo.version} schema=${schemaVersion} state=${authState._}\n`);
        return 0;
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        process.stderr.write(`SMOKE_TEST_FAILED ${message}\n`);
        return 1;
    }
}
function createMainWindow() {
    const preloadPath = node_path_1.default.join(__dirname, '..', 'preload', 'index.js');
    const win = new electron_1.BrowserWindow({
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
        logger_1.logger.error(`Preload script failed (${failedPreloadPath}):`, error);
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, targetUrl) => {
        const allowedPrefix = electron_1.app.isPackaged ? 'file://' : 'http://localhost:3000';
        if (!targetUrl.startsWith(allowedPrefix)) {
            event.preventDefault();
        }
    });
    if (process.env.ELECTRON_DEV_URL) {
        void win.loadURL(process.env.ELECTRON_DEV_URL);
    }
    else {
        void win.loadFile(node_path_1.default.join(__dirname, '..', '..', 'dist', 'index.html'));
    }
    return win;
}
function applyContentSecurityPolicy() {
    electron_1.session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        callback({
            responseHeaders: {
                ...details.responseHeaders,
                'Content-Security-Policy': [STRICT_CSP],
            },
        });
    });
}
async function bootstrapApp() {
    (0, logger_1.initLogger)();
    if (isSmokeTest) {
        const exitCode = await runSmokeTest();
        electron_1.app.exit(exitCode);
        return;
    }
    const userDataDir = electron_1.app.getPath('userData');
    const accountsRootDir = node_path_1.default.join(userDataDir, 'accounts');
    const dbPath = node_path_1.default.join(userDataDir, 'telegram-account-manager.sqlite');
    (0, protocol_1.mountTgFileProtocolHandler)(accountsRootDir);
    applyContentSecurityPolicy();
    const tdInfo = (0, loader_1.configureTdlib)(electron_1.app.isPackaged, 1);
    logger_1.logger.info(`Loaded TDLib ${tdInfo.version} from ${node_path_1.default.basename(tdInfo.tdjsonPath)}`);
    const db = new database_1.AppDatabase(dbPath, (localPath) => (0, protocol_1.buildTgFileUrl)(accountsRootDir, localPath));
    const credentials = new credentials_1.CredentialStore(userDataDir);
    const manager = new manager_1.TelegramAccountManager(accountsRootDir, db, credentials, loader_1.createRealTdClient, {
        onAuthFlowChanged: (payload) => broadcast({ type: 'auth-flow', payload }),
        onAccountsChanged: (payload) => broadcast({ type: 'accounts-updated', payload }),
        onSyncProgress: (payload) => broadcast({ type: 'sync-progress', payload }),
        onDataUpdated: (accountId) => broadcast({ type: 'data-updated', payload: { accountId } }),
        onBulkJobChanged: (payload) => broadcast({ type: 'bulk-job', payload }),
        onLog: (level, msg) => logger_1.logger[level](msg),
        appVersion: electron_1.app.getVersion(),
        deviceModel: `${node_os_1.default.platform()} ${node_os_1.default.arch()}`,
        systemVersion: node_os_1.default.release(),
        systemLanguageCode: electron_1.app.getLocale() || 'en',
    });
    manager.setOnlineStatus(electron_1.net.isOnline());
    appDb = db;
    accountManager = manager;
    const ipcDeps = {
        db,
        credentials,
        manager,
        userDataDir,
        appVersion: electron_1.app.getVersion(),
        broadcastSettings: (snapshot) => {
            broadcast({ type: 'settings-updated', payload: snapshot });
        },
    };
    (0, ipc_handlers_1.registerIpcHandlers)(ipcDeps);
    mainWindow = createMainWindow();
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
    // Reconnect saved accounts automatically without asking for a new code.
    void manager.reconnectSavedAccounts();
}
const gotSingleInstanceLock = isSmokeTest ? true : electron_1.app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
    electron_1.app.quit();
}
else {
    electron_1.app.on('second-instance', () => {
        if (mainWindow) {
            if (mainWindow.isMinimized()) {
                mainWindow.restore();
            }
            mainWindow.focus();
        }
    });
    void electron_1.app.whenReady().then(() => bootstrapApp());
    electron_1.app.on('before-quit', (event) => {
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
            .catch((err) => {
            logger_1.logger.error('Error closing TDLib clients on shutdown', err);
        })
            .finally(() => {
            appDb?.close();
            electron_1.app.quit();
        });
    });
    electron_1.app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            electron_1.app.quit();
        }
    });
}
//# sourceMappingURL=index.js.map