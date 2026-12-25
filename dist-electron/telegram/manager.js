"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TelegramAccountManager = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const domain_1 = require("../shared/domain");
const sync_1 = require("./sync");
const tdlib_interface_1 = require("./tdlib-interface");
class TelegramAccountManager {
    accountsRootDir;
    db;
    credentials;
    createClient;
    callbacks;
    activeClients = new Map();
    pendingClient = null;
    pendingAuthFlow = null;
    pendingLastPhoneNumber = null;
    currentBulkJob = null;
    bulkCancelRequested = false;
    isOnline = true;
    constructor(accountsRootDir, db, credentials, createClient, callbacks) {
        this.accountsRootDir = accountsRootDir;
        this.db = db;
        this.credentials = credentials;
        this.createClient = createClient;
        this.callbacks = callbacks;
        node_fs_1.default.mkdirSync(this.accountsRootDir, { recursive: true });
    }
    setOnlineStatus(online) {
        this.isOnline = online;
    }
    getAuthFlowSnapshot() {
        return this.pendingAuthFlow ? { ...this.pendingAuthFlow } : null;
    }
    getBulkJobSnapshot() {
        return this.currentBulkJob ? this.cloneBulkJob(this.currentBulkJob) : null;
    }
    cancelBulkJob() {
        if (this.currentBulkJob && this.currentBulkJob.status === 'running') {
            this.bulkCancelRequested = true;
        }
    }
    cloneBulkJob(job) {
        return {
            ...job,
            items: job.items.map((item) => ({ ...item })),
        };
    }
    emitBulkJob(job) {
        this.currentBulkJob = job;
        this.callbacks.onBulkJobChanged?.(job ? this.cloneBulkJob(job) : null);
    }
    assertNoRunningBulkJob() {
        if (this.currentBulkJob && this.currentBulkJob.status === 'running') {
            throw new Error('Another bulk operation is currently running. Wait for it to finish or cancel it first.');
        }
    }
    getAccountDisplayName(accountId) {
        const rec = this.db.getAccountById(accountId);
        if (!rec) {
            return accountId;
        }
        return (0, domain_1.formatDisplayName)(rec.firstName, rec.lastName);
    }
    async sleepCancelable(ms) {
        const end = Date.now() + ms;
        while (Date.now() < end && !this.bulkCancelRequested) {
            await new Promise((resolve) => setTimeout(resolve, Math.min(250, end - Date.now())));
        }
    }
    getSyncProgressMap() {
        const result = {};
        for (const [accountId, managed] of this.activeClients.entries()) {
            if (managed.syncEngine) {
                result[accountId] = managed.syncEngine.getProgress();
            }
        }
        return result;
    }
    getAccountDir(accountId) {
        const resolved = node_path_1.default.resolve(this.accountsRootDir, accountId);
        const rootWithSep = node_path_1.default.resolve(this.accountsRootDir) + node_path_1.default.sep;
        if (!resolved.startsWith(rootWithSep)) {
            throw new Error('Invalid account storage path.');
        }
        return resolved;
    }
    emitAccounts() {
        const selectedId = this.db.getSelectedAccountId();
        this.callbacks.onAccountsChanged(this.db.listAccounts(selectedId));
    }
    emitAuthFlow(snapshot) {
        this.pendingAuthFlow = snapshot;
        this.callbacks.onAuthFlowChanged(snapshot ? { ...snapshot } : null);
    }
    createManagedClient(accountId) {
        if (this.activeClients.has(accountId)) {
            throw new Error(`Account folder ${accountId} is already open by another TDLib client.`);
        }
        if (this.pendingClient && this.pendingClient.accountId === accountId) {
            throw new Error(`Pending login folder ${accountId} is already open.`);
        }
        const accountDir = this.getAccountDir(accountId);
        node_fs_1.default.mkdirSync(node_path_1.default.join(accountDir, 'db'), { recursive: true });
        node_fs_1.default.mkdirSync(node_path_1.default.join(accountDir, 'files'), { recursive: true });
        let resolveClosed;
        const closedPromise = new Promise((resolve) => {
            resolveClosed = resolve;
        });
        const client = this.createClient();
        const managed = {
            accountId,
            accountDir,
            client,
            syncEngine: null,
            updateListener: () => undefined,
            errorListener: () => undefined,
            connectionState: 'connecting',
            isAuthorized: false,
            isLoggingOut: false,
            isClosing: false,
            tdlibParamsSent: false,
            tdlibParamsPromise: null,
            closedPromise,
            resolveClosed,
        };
        managed.syncEngine = new sync_1.AccountSyncEngine(accountId, client, this.db, {
            onProgress: (progress) => this.callbacks.onSyncProgress(progress),
            onDataUpdated: (id) => this.callbacks.onDataUpdated(id),
            onSessionTerminated: (id, msg) => {
                this.db.updateAccountStatus(id, 'login_required', 'waiting_for_network', msg);
                this.emitAccounts();
            },
            onLog: (level, msg) => this.callbacks.onLog(level, msg),
        });
        // Register update listener BEFORE sending any TDLib parameters or login request.
        managed.updateListener = (update) => {
            this.handleUpdate(managed, update);
        };
        managed.errorListener = (err) => {
            const parsed = (0, tdlib_interface_1.extractTdError)(err);
            this.callbacks.onLog('error', `TDLib client error (${accountId}): ${parsed.message}`);
        };
        client.on('update', managed.updateListener);
        client.on('error', managed.errorListener);
        return managed;
    }
    sendTdlibParameters(managed) {
        if (managed.tdlibParamsSent) {
            return Promise.resolve();
        }
        if (managed.tdlibParamsPromise) {
            return managed.tdlibParamsPromise;
        }
        const promise = (async () => {
            const creds = this.credentials.load();
            if (!creds) {
                throw new Error('Telegram API credentials are not configured yet.');
            }
            const encryptionKey = this.credentials.getOrCreateAccountDbKey(managed.accountDir);
            await managed.client.invoke({
                _: 'setTdlibParameters',
                use_test_dc: false,
                database_directory: node_path_1.default.join(managed.accountDir, 'db'),
                files_directory: node_path_1.default.join(managed.accountDir, 'files'),
                database_encryption_key: encryptionKey,
                use_file_database: true,
                use_chat_info_database: true,
                use_message_database: false,
                use_secret_chats: false,
                api_id: creds.apiId,
                api_hash: creds.apiHash,
                system_language_code: this.callbacks.systemLanguageCode,
                device_model: this.callbacks.deviceModel,
                system_version: this.callbacks.systemVersion,
                application_version: this.callbacks.appVersion,
            });
            managed.tdlibParamsSent = true;
        })().finally(() => {
            managed.tdlibParamsPromise = null;
        });
        managed.tdlibParamsPromise = promise;
        return promise;
    }
    handleUpdate(managed, update) {
        managed.syncEngine?.handleUpdate(update);
        if (update._ === 'updateConnectionState') {
            const mapped = (0, domain_1.mapConnectionState)(update.state);
            managed.connectionState = mapped;
            if (this.activeClients.has(managed.accountId)) {
                const account = this.db.getAccountById(managed.accountId);
                if (account && !managed.isLoggingOut && account.status !== 'login_required') {
                    const nextStatus = mapped === 'waiting_for_network' ? 'offline' : managed.isAuthorized ? 'ready' : 'connecting';
                    this.db.updateAccountStatus(managed.accountId, nextStatus, mapped, account.lastError);
                    this.emitAccounts();
                }
            }
            return;
        }
        if (update._ === 'updateAuthorizationState') {
            void this.handleAuthorizationState(managed, update.authorization_state);
        }
    }
    async handleAuthorizationState(managed, state) {
        const isPending = this.pendingClient?.accountId === managed.accountId;
        const desc = (0, domain_1.describeAuthorizationState)(state);
        if (state._ === 'authorizationStateWaitTdlibParameters') {
            if (managed.tdlibParamsSent || managed.tdlibParamsPromise) {
                return;
            }
            if (isPending) {
                this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, true, null));
            }
            try {
                await this.sendTdlibParameters(managed);
            }
            catch (err) {
                if (managed.isClosing) {
                    return;
                }
                const parsed = (0, tdlib_interface_1.extractTdError)(err);
                this.callbacks.onLog('error', `setTdlibParameters failed: ${parsed.message}`);
                if (isPending) {
                    this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, false, parsed.message));
                }
                else {
                    this.db.updateAccountStatus(managed.accountId, 'error', managed.connectionState, parsed.message);
                    this.emitAccounts();
                }
            }
            return;
        }
        if (state._ === 'authorizationStateReady') {
            if (managed.isAuthorized) {
                return;
            }
            managed.isAuthorized = true;
            try {
                const me = await managed.client.invoke({ _: 'getMe' });
                const telegramId = (0, domain_1.toTelegramIdString)(me.id);
                const existingByTgId = this.db.getAccountByTelegramId(telegramId);
                if (isPending && existingByTgId && existingByTgId.id !== managed.accountId) {
                    // Reject duplicate Telegram user ID and log out the duplicate session immediately.
                    this.callbacks.onLog('warn', `Duplicate Telegram account rejected (existing account ${existingByTgId.id}). Logging out duplicate session.`);
                    this.emitAuthFlow({
                        ...this.buildAuthFlowSnapshot(managed.accountId, state, true, null),
                        error: 'This Telegram account is already added. Logging out duplicate session.',
                    });
                    managed.isLoggingOut = true;
                    await managed.client.invoke({ _: 'logOut' }).catch(() => undefined);
                    await this.waitForClosedWithTimeout(managed, 8000);
                    this.cleanupManagedClient(managed);
                    this.pendingClient = null;
                    this.pendingLastPhoneNumber = null;
                    this.removeFolderSafe(managed.accountDir);
                    this.emitAuthFlow({
                        ...this.buildAuthFlowSnapshot(managed.accountId, { _: 'authorizationStateClosed' }, false, 'This Telegram account is already added.'),
                        canCancel: true,
                    });
                    return;
                }
                const existingRecord = this.db.getAccountById(managed.accountId);
                const photoPath = me.profile_photo?.small.local.is_downloading_completed &&
                    me.profile_photo.small.local.path
                    ? me.profile_photo.small.local.path
                    : existingRecord?.photoLocalPath ?? null;
                this.db.upsertAccount({
                    id: managed.accountId,
                    telegramId,
                    firstName: me.first_name,
                    lastName: me.last_name,
                    username: (0, domain_1.extractPrimaryUsername)(me.usernames),
                    phoneNumber: me.phone_number && me.phone_number.trim().length > 0 ? me.phone_number : null,
                    photoLocalPath: photoPath,
                    status: 'syncing',
                    connectionState: managed.connectionState,
                    lastSyncedAt: existingRecord?.lastSyncedAt ?? null,
                    lastError: null,
                    createdAt: existingRecord?.createdAt ?? new Date().toISOString(),
                });
                if (isPending) {
                    this.pendingClient = null;
                    this.pendingLastPhoneNumber = null;
                    this.activeClients.set(managed.accountId, managed);
                    this.db.setSelectedAccountId(managed.accountId);
                    this.emitAuthFlow(null);
                }
                this.emitAccounts();
                void managed.syncEngine?.runFullSync(!this.isOnline);
            }
            catch (err) {
                const parsed = (0, tdlib_interface_1.extractTdError)(err);
                this.callbacks.onLog('error', `Failed after authorizationStateReady: ${parsed.message}`);
                if (isPending) {
                    this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, false, parsed.message));
                }
            }
            return;
        }
        if (state._ === 'authorizationStateLoggingOut') {
            managed.isLoggingOut = true;
            if (isPending) {
                this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, true, null));
            }
            else {
                this.db.updateAccountStatus(managed.accountId, 'logging_out', managed.connectionState, null);
                this.emitAccounts();
            }
            return;
        }
        if (state._ === 'authorizationStateClosing') {
            managed.isClosing = true;
            if (isPending) {
                this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, true, null));
            }
            return;
        }
        if (state._ === 'authorizationStateClosed') {
            managed.resolveClosed();
            const wasActive = this.activeClients.has(managed.accountId);
            if (wasActive && !managed.isLoggingOut && !managed.isClosing) {
                // Session ended unexpectedly (e.g., terminated from another device).
                this.cleanupManagedClient(managed);
                this.activeClients.delete(managed.accountId);
                this.db.updateAccountStatus(managed.accountId, 'login_required', 'waiting_for_network', 'Session ended from another device. Please reconnect or re-add this account.');
                this.emitAccounts();
            }
            if (isPending && !managed.isClosing && !managed.isLoggingOut) {
                this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, false, desc.summary));
            }
            return;
        }
        // Active login flow states for pending login OR re-auth required on existing account.
        if (isPending) {
            this.emitAuthFlow(this.buildAuthFlowSnapshot(managed.accountId, state, false, null));
            return;
        }
        // Saved account dropped out of Ready back to Phone/QR/Password/etc.
        if (this.activeClients.has(managed.accountId)) {
            managed.isAuthorized = false;
            this.db.updateAccountStatus(managed.accountId, 'login_required', managed.connectionState, 'Telegram requested login again. Please sign in to restore this account.');
            this.emitAccounts();
        }
    }
    buildAuthFlowSnapshot(pendingAccountId, state, busy, error, retryAfterSeconds = null) {
        const desc = (0, domain_1.describeAuthorizationState)(state);
        const base = {
            pendingAccountId,
            state: desc.state,
            isUnknownState: desc.isUnknownState,
            summary: desc.summary,
            busy,
            error,
            retryAfterSeconds,
            qrLink: null,
            phoneNumberMasked: (0, domain_1.maskPhoneNumber)(this.pendingLastPhoneNumber),
            codeTimeoutSeconds: null,
            canResendCode: false,
            codeTypeLabel: null,
            passwordHint: null,
            hasRecoveryEmail: false,
            recoveryEmailPattern: null,
            emailPattern: null,
            emailCodeLength: null,
            allowAppleId: false,
            allowGoogleId: false,
            storeProductId: null,
            supportEmailAddress: null,
            registrationTermsText: null,
            canCancel: desc.canCancel,
        };
        const s = state;
        switch (s._) {
            case 'authorizationStateWaitOtherDeviceConfirmation':
                base.qrLink = s.link;
                break;
            case 'authorizationStateWaitCode':
                base.phoneNumberMasked = (0, domain_1.maskPhoneNumber)(s.code_info.phone_number);
                base.codeTimeoutSeconds = s.code_info.timeout;
                base.canResendCode = Boolean(s.code_info.next_type);
                base.codeTypeLabel = s.code_info.type._;
                break;
            case 'authorizationStateWaitPassword':
                base.passwordHint = s.password_hint || null;
                base.hasRecoveryEmail = s.has_recovery_email_address;
                base.recoveryEmailPattern = s.recovery_email_address_pattern || null;
                break;
            case 'authorizationStateWaitEmailAddress':
                base.allowAppleId = s.allow_apple_id;
                base.allowGoogleId = s.allow_google_id;
                break;
            case 'authorizationStateWaitEmailCode':
                base.allowAppleId = s.allow_apple_id;
                base.allowGoogleId = s.allow_google_id;
                base.emailPattern = s.code_info.email_address_pattern;
                base.emailCodeLength = s.code_info.length;
                base.canResendCode = true;
                break;
            case 'authorizationStateWaitPremiumPurchase':
                base.storeProductId = s.store_product_id;
                base.supportEmailAddress = s.support_email_address;
                break;
            case 'authorizationStateWaitRegistration':
                base.registrationTermsText = s.terms_of_service?.text.text ?? null;
                break;
            default:
                break;
        }
        return base;
    }
    async reconnectSavedAccounts() {
        if (!this.credentials.load()) {
            return;
        }
        const accounts = this.db.listAccounts();
        for (const account of accounts) {
            if (this.activeClients.has(account.id)) {
                continue;
            }
            try {
                const managed = this.createManagedClient(account.id);
                this.activeClients.set(account.id, managed);
                this.db.updateAccountStatus(account.id, 'connecting', 'connecting', null);
                // Trigger TDLib initialization by asking for current auth state.
                await managed.client.invoke({ _: 'getAuthorizationState' }).catch(() => undefined);
            }
            catch (err) {
                const parsed = (0, tdlib_interface_1.extractTdError)(err);
                this.callbacks.onLog('error', `Failed to reconnect account ${account.id}: ${parsed.message}`);
                this.db.updateAccountStatus(account.id, 'error', 'waiting_for_network', parsed.message);
            }
        }
        this.emitAccounts();
    }
    async reconnectSingleAccount(accountId) {
        const existing = this.activeClients.get(accountId);
        if (existing) {
            await existing.client.invoke({ _: 'getAuthorizationState' }).catch(() => undefined);
            const updated = this.db.getAccountById(accountId, this.db.getSelectedAccountId());
            if (!updated) {
                throw new Error('Account not found.');
            }
            return updated;
        }
        const account = this.db.getAccountById(accountId);
        if (!account) {
            throw new Error('Account not found.');
        }
        const managed = this.createManagedClient(accountId);
        this.activeClients.set(accountId, managed);
        this.db.updateAccountStatus(accountId, 'connecting', 'connecting', null);
        this.emitAccounts();
        await managed.client.invoke({ _: 'getAuthorizationState' });
        const updated = this.db.getAccountById(accountId, this.db.getSelectedAccountId());
        if (!updated) {
            throw new Error('Account not found.');
        }
        return updated;
    }
    async startAddAccount() {
        if (!this.credentials.load()) {
            throw new Error('Please configure your Telegram API ID and API Hash first.');
        }
        if (this.pendingClient) {
            await this.cancelPendingLogin();
        }
        const newAccountId = `acc_${node_crypto_1.default.randomUUID().replace(/-/g, '')}`;
        const managed = this.createManagedClient(newAccountId);
        this.pendingClient = managed;
        this.pendingLastPhoneNumber = null;
        const initial = this.buildAuthFlowSnapshot(newAccountId, { _: 'authorizationStateWaitTdlibParameters' }, true, null);
        this.emitAuthFlow(initial);
        const state = await managed.client.invoke({ _: 'getAuthorizationState' });
        await this.handleAuthorizationState(managed, state);
        return this.pendingAuthFlow ?? initial;
    }
    async submitPhoneNumber(phoneNumber) {
        const managed = this.requirePendingClient();
        this.pendingLastPhoneNumber = phoneNumber;
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            await managed.client.invoke({
                _: 'setAuthenticationPhoneNumber',
                phone_number: phoneNumber,
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async requestQrLogin() {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            const otherIds = this.db
                .listAccounts()
                .map((a) => Number.parseInt(a.telegramId, 10))
                .filter((n) => Number.isSafeInteger(n) && n > 0);
            await managed.client.invoke({
                _: 'requestQrCodeAuthentication',
                other_user_ids: otherIds,
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async submitAuthCode(code) {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            // Never retry a wrong code automatically.
            await managed.client.invoke({
                _: 'checkAuthenticationCode',
                code,
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async resendAuthCode() {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            await managed.client.invoke({
                _: 'resendAuthenticationCode',
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async submitPassword(password) {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            // Never retry a wrong password automatically.
            await managed.client.invoke({
                _: 'checkAuthenticationPassword',
                password,
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async submitEmailAddress(emailAddress) {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            await managed.client.invoke({
                _: 'setAuthenticationEmailAddress',
                email_address: emailAddress,
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async submitEmailCode(code) {
        const managed = this.requirePendingClient();
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({ ...this.pendingAuthFlow, busy: true, error: null });
        }
        try {
            await managed.client.invoke({
                _: 'checkAuthenticationEmailCode',
                code: {
                    _: 'emailAddressAuthenticationCode',
                    code,
                },
            });
        }
        catch (err) {
            this.handlePendingActionError(err);
        }
        return this.requirePendingSnapshot();
    }
    async cancelPendingLogin() {
        const managed = this.pendingClient;
        this.pendingClient = null;
        this.pendingLastPhoneNumber = null;
        this.emitAuthFlow(null);
        if (!managed) {
            return;
        }
        managed.isClosing = true;
        await managed.client.close().catch(() => undefined);
        await this.waitForClosedWithTimeout(managed, 5000);
        this.cleanupManagedClient(managed);
        this.removeFolderSafe(managed.accountDir);
    }
    async logoutAccount(accountId) {
        const managed = this.activeClients.get(accountId);
        const accountDir = this.getAccountDir(accountId);
        if (managed) {
            managed.isLoggingOut = true;
            this.db.updateAccountStatus(accountId, 'logging_out', managed.connectionState, null);
            this.emitAccounts();
            try {
                await managed.client.invoke({ _: 'logOut' });
                await this.waitForClosedWithTimeout(managed, 8000);
            }
            catch (err) {
                const parsed = (0, tdlib_interface_1.extractTdError)(err);
                if (!(0, domain_1.isSessionTerminatedError)(parsed.code, parsed.message)) {
                    this.callbacks.onLog('warn', `logOut returned error for ${accountId}: ${parsed.message}`);
                }
                managed.isClosing = true;
                await managed.client.close().catch(() => undefined);
                await this.waitForClosedWithTimeout(managed, 4000);
            }
            finally {
                this.cleanupManagedClient(managed);
                this.activeClients.delete(accountId);
            }
        }
        this.removeFolderSafe(accountDir);
        this.db.deleteAccountCascade(accountId);
        if (this.db.getSelectedAccountId() === accountId) {
            const remaining = this.db.listAccounts();
            this.db.setSelectedAccountId(remaining[0]?.id ?? null);
        }
        this.emitAccounts();
    }
    async syncAccount(accountId) {
        const managed = this.activeClients.get(accountId);
        if (!managed || !managed.syncEngine) {
            throw new Error('Account is not currently connected. Reconnect or sign in again.');
        }
        if (!managed.isAuthorized) {
            throw new Error('Account requires login before syncing.');
        }
        this.db.updateAccountStatus(accountId, 'syncing', managed.connectionState, null);
        this.emitAccounts();
        const result = await managed.syncEngine.runFullSync(!this.isOnline);
        this.emitAccounts();
        return result;
    }
    async syncAllAccounts() {
        const results = [];
        for (const [accountId, managed] of this.activeClients.entries()) {
            if (managed.isAuthorized && managed.syncEngine) {
                results.push(await this.syncAccount(accountId));
            }
        }
        return results;
    }
    async bulkSyncAccounts(accountIds) {
        const results = [];
        for (const accountId of accountIds) {
            const managed = this.activeClients.get(accountId);
            if (managed && managed.isAuthorized && managed.syncEngine) {
                results.push(await this.syncAccount(accountId));
            }
        }
        return results;
    }
    async bulkReconnectAccounts(accountIds) {
        const updated = [];
        for (const accountId of accountIds) {
            try {
                updated.push(await this.reconnectSingleAccount(accountId));
            }
            catch (err) {
                const parsed = (0, tdlib_interface_1.extractTdError)(err);
                this.callbacks.onLog('warn', `Failed to reconnect ${accountId}: ${parsed.message}`);
            }
        }
        this.emitAccounts();
        return updated;
    }
    pickReadyClient(preferredAccountId) {
        if (preferredAccountId) {
            const preferred = this.activeClients.get(preferredAccountId);
            if (preferred && preferred.isAuthorized) {
                return preferred;
            }
        }
        for (const managed of this.activeClients.values()) {
            if (managed.isAuthorized) {
                return managed;
            }
        }
        throw new Error('No connected Telegram account is available to resolve this link.');
    }
    async resolveJoinTarget(rawTarget, preferredAccountId) {
        const parsed = (0, domain_1.parseTelegramTarget)(rawTarget);
        if (!parsed) {
            throw new Error('Enter a valid @username, t.me/username, or t.me/+invite link.');
        }
        const managed = this.pickReadyClient(preferredAccountId);
        if (parsed.kind === 'invite') {
            const info = await managed.client.invoke({
                _: 'checkChatInviteLink',
                invite_link: parsed.value,
            });
            let chatTypeLabel = 'Group';
            if (info.type._ === 'inviteLinkChatTypeChannel') {
                chatTypeLabel = 'Channel';
            }
            else if (info.type._ === 'inviteLinkChatTypeSupergroup') {
                chatTypeLabel = 'Supergroup';
            }
            return {
                kind: 'invite',
                normalizedTarget: parsed.normalized,
                title: info.title,
                description: info.description,
                memberCount: info.member_count > 0 ? info.member_count : null,
                isPublic: info.is_public,
                createsJoinRequest: info.creates_join_request,
                chatTypeLabel,
            };
        }
        const chat = await managed.client.invoke({
            _: 'searchPublicChat',
            username: parsed.value,
        });
        let chatTypeLabel;
        let memberCount = null;
        let description = '';
        if (chat.type._ === 'chatTypeSupergroup') {
            chatTypeLabel = chat.type.is_channel ? 'Channel' : 'Supergroup';
            try {
                const sg = await managed.client.invoke({
                    _: 'getSupergroup',
                    supergroup_id: chat.type.supergroup_id,
                });
                memberCount = sg.member_count > 0 ? sg.member_count : null;
            }
            catch {
                memberCount = null;
            }
            try {
                const full = await managed.client.invoke({
                    _: 'getSupergroupFullInfo',
                    supergroup_id: chat.type.supergroup_id,
                });
                description = full.description;
                if (memberCount === null && full.member_count > 0) {
                    memberCount = full.member_count;
                }
            }
            catch {
                // Preview description is optional.
            }
        }
        else if (chat.type._ === 'chatTypeBasicGroup') {
            chatTypeLabel = 'Basic group';
        }
        else {
            throw new Error('This username belongs to a user or bot, not a group or channel.');
        }
        return {
            kind: 'username',
            normalizedTarget: parsed.normalized,
            title: chat.title,
            description,
            memberCount,
            isPublic: true,
            createsJoinRequest: false,
            chatTypeLabel,
        };
    }
    createBulkJob(kind, title, items) {
        this.bulkCancelRequested = false;
        const job = {
            id: `job_${node_crypto_1.default.randomUUID().replace(/-/g, '').slice(0, 12)}`,
            kind,
            title,
            status: 'running',
            total: items.length,
            completed: 0,
            succeeded: 0,
            skipped: 0,
            failed: 0,
            retryAfterSeconds: null,
            items,
            startedAt: new Date().toISOString(),
            finishedAt: null,
        };
        this.emitBulkJob(job);
        return job;
    }
    async runBulkJobLoop(job, delayMs, executeItem) {
        const affectedAccounts = new Set();
        try {
            for (let i = 0; i < job.items.length; i += 1) {
                const item = job.items[i];
                if (!item) {
                    continue;
                }
                if (this.bulkCancelRequested) {
                    for (let j = i; j < job.items.length; j += 1) {
                        const rem = job.items[j];
                        if (rem && rem.status === 'pending') {
                            rem.status = 'skipped';
                            rem.message = 'Cancelled';
                            job.skipped += 1;
                            job.completed += 1;
                        }
                    }
                    job.status = 'cancelled';
                    job.finishedAt = new Date().toISOString();
                    this.emitBulkJob(job);
                    return;
                }
                item.status = 'running';
                item.message = 'Processing…';
                this.emitBulkJob(job);
                try {
                    const outcome = await executeItem(item);
                    item.status = outcome.status;
                    item.message = outcome.message;
                    if (outcome.status === 'success') {
                        job.succeeded += 1;
                        affectedAccounts.add(item.accountId);
                    }
                    else if (outcome.status === 'skipped') {
                        job.skipped += 1;
                    }
                    else {
                        job.failed += 1;
                    }
                }
                catch (err) {
                    const parsed = (0, tdlib_interface_1.extractTdError)(err);
                    const retryAfter = (0, domain_1.parseRetryAfterSeconds)(parsed.code, parsed.message);
                    if (retryAfter !== null) {
                        item.status = 'rate_limited';
                        item.message = `Rate limited (wait ${retryAfter}s)`;
                        job.failed += 1;
                        job.completed += 1;
                        job.retryAfterSeconds = retryAfter;
                        for (let j = i + 1; j < job.items.length; j += 1) {
                            const rem = job.items[j];
                            if (rem && rem.status === 'pending') {
                                rem.status = 'skipped';
                                rem.message = 'Paused due to Telegram rate limit';
                                job.skipped += 1;
                                job.completed += 1;
                            }
                        }
                        job.status = 'rate_limited';
                        job.finishedAt = new Date().toISOString();
                        this.callbacks.onLog('warn', `Bulk job ${job.kind} paused by FLOOD_WAIT (${retryAfter}s).`);
                        this.emitBulkJob(job);
                        return;
                    }
                    item.status = 'error';
                    item.message = parsed.message || 'Operation failed';
                    job.failed += 1;
                }
                job.completed += 1;
                this.emitBulkJob(job);
                if (i < job.items.length - 1 && delayMs > 0 && !this.bulkCancelRequested) {
                    await this.sleepCancelable(delayMs);
                }
            }
            job.status = 'completed';
            job.finishedAt = new Date().toISOString();
            this.emitBulkJob(job);
        }
        finally {
            for (const accountId of affectedAccounts) {
                this.callbacks.onDataUpdated(accountId);
            }
            this.emitAccounts();
        }
    }
    async startBulkJoin(rawTarget, accountIds, delaySeconds) {
        this.assertNoRunningBulkJob();
        const parsed = (0, domain_1.parseTelegramTarget)(rawTarget);
        if (!parsed) {
            throw new Error('Enter a valid @username, t.me/username, or t.me/+invite link.');
        }
        const uniqueAccountIds = [...new Set(accountIds)];
        const items = uniqueAccountIds.map((accountId) => ({
            key: `${accountId}:${parsed.normalized}`,
            accountId,
            accountName: this.getAccountDisplayName(accountId),
            targetLabel: parsed.normalized,
            status: 'pending',
            message: 'Waiting',
        }));
        const job = this.createBulkJob('join_chat', `Join ${parsed.normalized}`, items);
        void this.runBulkJobLoop(job, delaySeconds * 1000, async (item) => {
            const managed = this.activeClients.get(item.accountId);
            if (!managed || !managed.isAuthorized) {
                return { status: 'skipped', message: 'Account is not connected' };
            }
            if (parsed.kind === 'invite') {
                try {
                    const joinResult = await managed.client.invoke({
                        _: 'joinChatByInviteLink',
                        invite_link: parsed.value,
                    });
                    if (joinResult._ === 'chatJoinResultRequestSent') {
                        return { status: 'success', message: 'Join request sent' };
                    }
                    if (joinResult._ === 'chatJoinResultGuardBotApprovalRequired') {
                        return { status: 'skipped', message: 'Guard bot approval required in Telegram app' };
                    }
                    if (joinResult._ === 'chatJoinResultDeclined') {
                        return { status: 'error', message: 'Join request declined' };
                    }
                    const joined = await managed.client.invoke({
                        _: 'getChat',
                        chat_id: joinResult.chat_id,
                    });
                    this.db.upsertChat({
                        accountId: item.accountId,
                        telegramId: (0, domain_1.toTelegramIdString)(joined.id),
                        kind: joined.type._ === 'chatTypeSupergroup' && joined.type.is_channel
                            ? 'channel'
                            : joined.type._ === 'chatTypeSupergroup'
                                ? 'supergroup'
                                : 'basic_group',
                        title: joined.title || parsed.normalized,
                        username: null,
                        memberCount: null,
                        role: 'member',
                        isArchived: false,
                        isMuted: false,
                        photoLocalPath: null,
                        upgradedFromBasicGroupId: null,
                        updatedAt: new Date().toISOString(),
                    });
                    return { status: 'success', message: `Joined ${joined.title}` };
                }
                catch (err) {
                    const tdErr = (0, tdlib_interface_1.extractTdError)(err);
                    if (/USER_ALREADY_PARTICIPANT/i.test(tdErr.message)) {
                        return { status: 'skipped', message: 'Already a member' };
                    }
                    if (/INVITE_REQUEST_SENT/i.test(tdErr.message)) {
                        return { status: 'success', message: 'Join request sent' };
                    }
                    throw err;
                }
            }
            const chat = await managed.client.invoke({
                _: 'searchPublicChat',
                username: parsed.value,
            });
            if (chat.type._ !== 'chatTypeSupergroup' && chat.type._ !== 'chatTypeBasicGroup') {
                return { status: 'error', message: 'Not a group or channel' };
            }
            try {
                await managed.client.invoke({
                    _: 'joinChat',
                    chat_id: chat.id,
                });
            }
            catch (err) {
                const tdErr = (0, tdlib_interface_1.extractTdError)(err);
                if (/USER_ALREADY_PARTICIPANT/i.test(tdErr.message)) {
                    return { status: 'skipped', message: 'Already a member' };
                }
                if (/INVITE_REQUEST_SENT/i.test(tdErr.message)) {
                    return { status: 'success', message: 'Join request sent' };
                }
                throw err;
            }
            this.db.upsertChat({
                accountId: item.accountId,
                telegramId: (0, domain_1.toTelegramIdString)(chat.id),
                kind: chat.type._ === 'chatTypeSupergroup' && chat.type.is_channel ? 'channel' : chat.type._ === 'chatTypeSupergroup' ? 'supergroup' : 'basic_group',
                title: chat.title || parsed.normalized,
                username: parsed.value,
                memberCount: null,
                role: 'member',
                isArchived: false,
                isMuted: false,
                photoLocalPath: null,
                upgradedFromBasicGroupId: null,
                updatedAt: new Date().toISOString(),
            });
            return { status: 'success', message: `Joined ${chat.title}` };
        });
        return this.cloneBulkJob(job);
    }
    async startBulkLeave(targets, delaySeconds) {
        this.assertNoRunningBulkJob();
        const seen = new Set();
        const items = [];
        for (const t of targets) {
            const key = `${t.accountId}:${t.telegramId}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            items.push({
                key,
                accountId: t.accountId,
                accountName: this.getAccountDisplayName(t.accountId),
                targetLabel: t.title || t.telegramId,
                status: 'pending',
                message: 'Waiting',
            });
        }
        const job = this.createBulkJob('leave_chats', `Leave ${items.length} selected chat${items.length === 1 ? '' : 's'}`, items);
        void this.runBulkJobLoop(job, delaySeconds * 1000, async (item) => {
            const managed = this.activeClients.get(item.accountId);
            if (!managed || !managed.isAuthorized) {
                return { status: 'skipped', message: 'Account is not connected' };
            }
            const chatIdStr = item.key.slice(item.accountId.length + 1);
            const chatIdNum = Number(chatIdStr);
            if (!Number.isSafeInteger(chatIdNum)) {
                return { status: 'error', message: 'Invalid chat ID' };
            }
            try {
                await managed.client.invoke({
                    _: 'leaveChat',
                    chat_id: chatIdNum,
                });
            }
            catch (err) {
                const tdErr = (0, tdlib_interface_1.extractTdError)(err);
                if (/USER_NOT_PARTICIPANT|CHANNEL_INVALID|CHAT_NOT_FOUND/i.test(tdErr.message)) {
                    this.db.deleteChat(item.accountId, chatIdStr);
                    return { status: 'skipped', message: 'Already left (removed locally)' };
                }
                throw err;
            }
            this.db.deleteChat(item.accountId, chatIdStr);
            this.callbacks.onDataUpdated(item.accountId);
            return { status: 'success', message: 'Left chat' };
        });
        return this.cloneBulkJob(job);
    }
    async startBulkArchive(targets, archived) {
        this.assertNoRunningBulkJob();
        const seen = new Set();
        const items = [];
        for (const t of targets) {
            const key = `${t.accountId}:${t.telegramId}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            items.push({
                key,
                accountId: t.accountId,
                accountName: this.getAccountDisplayName(t.accountId),
                targetLabel: t.title || t.telegramId,
                status: 'pending',
                message: 'Waiting',
            });
        }
        const job = this.createBulkJob(archived ? 'archive_chats' : 'unarchive_chats', `${archived ? 'Archive' : 'Unarchive'} ${items.length} chat${items.length === 1 ? '' : 's'}`, items);
        void this.runBulkJobLoop(job, 250, async (item) => {
            const managed = this.activeClients.get(item.accountId);
            if (!managed || !managed.isAuthorized) {
                return { status: 'skipped', message: 'Account is not connected' };
            }
            const chatIdStr = item.key.slice(item.accountId.length + 1);
            const chatIdNum = Number(chatIdStr);
            await managed.client.invoke({
                _: 'addChatToList',
                chat_id: chatIdNum,
                chat_list: archived ? { _: 'chatListArchive' } : { _: 'chatListMain' },
            });
            this.db.updateChatArchived(item.accountId, chatIdStr, archived);
            this.callbacks.onDataUpdated(item.accountId);
            return { status: 'success', message: archived ? 'Archived' : 'Moved to Main' };
        });
        return this.cloneBulkJob(job);
    }
    async startBulkMute(targets, muted) {
        this.assertNoRunningBulkJob();
        const seen = new Set();
        const items = [];
        for (const t of targets) {
            const key = `${t.accountId}:${t.telegramId}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            items.push({
                key,
                accountId: t.accountId,
                accountName: this.getAccountDisplayName(t.accountId),
                targetLabel: t.title || t.telegramId,
                status: 'pending',
                message: 'Waiting',
            });
        }
        const job = this.createBulkJob(muted ? 'mute_chats' : 'unmute_chats', `${muted ? 'Mute' : 'Unmute'} ${items.length} chat${items.length === 1 ? '' : 's'}`, items);
        void this.runBulkJobLoop(job, 250, async (item) => {
            const managed = this.activeClients.get(item.accountId);
            if (!managed || !managed.isAuthorized) {
                return { status: 'skipped', message: 'Account is not connected' };
            }
            const chatIdStr = item.key.slice(item.accountId.length + 1);
            const chatIdNum = Number(chatIdStr);
            await managed.client.invoke({
                _: 'setChatNotificationSettings',
                chat_id: chatIdNum,
                notification_settings: {
                    _: 'chatNotificationSettings',
                    use_default_mute_for: false,
                    mute_for: muted ? 400 * 86400 : 0,
                    use_default_sound: true,
                    sound_id: '0',
                    use_default_show_preview: true,
                    show_preview: true,
                    use_default_mute_stories: true,
                    mute_stories: false,
                    use_default_story_sound: true,
                    story_sound_id: '0',
                    use_default_show_story_poster: true,
                    show_story_poster: true,
                    use_default_disable_pinned_message_notifications: true,
                    disable_pinned_message_notifications: false,
                    use_default_disable_mention_notifications: true,
                    disable_mention_notifications: false,
                },
            });
            this.db.updateChatMuted(item.accountId, chatIdStr, muted);
            this.callbacks.onDataUpdated(item.accountId);
            return { status: 'success', message: muted ? 'Muted' : 'Unmuted' };
        });
        return this.cloneBulkJob(job);
    }
    async startBulkEditProfile(input) {
        this.assertNoRunningBulkJob();
        const uniqueAccountIds = [...new Set(input.accountIds)];
        const items = uniqueAccountIds.map((accountId) => ({
            key: `profile:${accountId}`,
            accountId,
            accountName: this.getAccountDisplayName(accountId),
            targetLabel: 'Account profile',
            status: 'pending',
            message: 'Waiting',
        }));
        const job = this.createBulkJob('edit_profile', `Update profile for ${items.length} account${items.length === 1 ? '' : 's'}`, items);
        void this.runBulkJobLoop(job, input.delaySeconds * 1000, async (item) => {
            const managed = this.activeClients.get(item.accountId);
            if (!managed || !managed.isAuthorized) {
                return { status: 'skipped', message: 'Account is not connected' };
            }
            const existing = this.db.getAccountById(item.accountId);
            const updates = [];
            if (input.firstName !== undefined || input.lastName !== undefined) {
                const nextFirst = input.firstName !== undefined && input.firstName.length > 0
                    ? input.firstName
                    : existing?.firstName || 'User';
                const nextLast = input.lastName !== undefined ? input.lastName : existing?.lastName ?? '';
                await managed.client.invoke({
                    _: 'setName',
                    first_name: nextFirst,
                    last_name: nextLast,
                });
                this.db.updateAccountName(item.accountId, nextFirst, nextLast);
                updates.push('name');
            }
            if (input.bio !== undefined) {
                await managed.client.invoke({
                    _: 'setBio',
                    bio: input.bio,
                });
                updates.push('bio');
            }
            if (updates.length === 0) {
                return { status: 'skipped', message: 'No changes specified' };
            }
            return { status: 'success', message: `Updated ${updates.join(' & ')}` };
        });
        return this.cloneBulkJob(job);
    }
    async closeAll(timeoutMs = 5000) {
        this.bulkCancelRequested = true;
        const all = [...this.activeClients.values()];
        if (this.pendingClient) {
            all.push(this.pendingClient);
        }
        await Promise.all(all.map(async (managed) => {
            managed.isClosing = true;
            managed.syncEngine?.dispose();
            await managed.client.close().catch(() => undefined);
            await this.waitForClosedWithTimeout(managed, timeoutMs);
            this.cleanupManagedClient(managed);
        }));
        this.activeClients.clear();
        this.pendingClient = null;
        this.emitAuthFlow(null);
    }
    wipeAllAccountFolders() {
        if (node_fs_1.default.existsSync(this.accountsRootDir)) {
            node_fs_1.default.rmSync(this.accountsRootDir, { recursive: true, force: true });
        }
        node_fs_1.default.mkdirSync(this.accountsRootDir, { recursive: true });
    }
    handlePendingActionError(err) {
        const parsed = (0, tdlib_interface_1.extractTdError)(err);
        const retryAfter = (0, domain_1.parseRetryAfterSeconds)(parsed.code, parsed.message);
        if ((0, domain_1.isNonRetryableAuthError)(parsed.message)) {
            this.callbacks.onLog('warn', `Authentication input rejected: ${parsed.message}`);
        }
        if (this.pendingAuthFlow) {
            this.emitAuthFlow({
                ...this.pendingAuthFlow,
                busy: false,
                error: parsed.message,
                retryAfterSeconds: retryAfter,
            });
        }
    }
    requirePendingClient() {
        if (!this.pendingClient) {
            throw new Error('No active login session. Start adding an account first.');
        }
        return this.pendingClient;
    }
    requirePendingSnapshot() {
        if (!this.pendingAuthFlow) {
            throw new Error('Login flow completed or was cancelled.');
        }
        return { ...this.pendingAuthFlow };
    }
    cleanupManagedClient(managed) {
        managed.syncEngine?.dispose();
        managed.client.off('update', managed.updateListener);
        managed.client.off('error', managed.errorListener);
    }
    async waitForClosedWithTimeout(managed, timeoutMs) {
        if (managed.client.isClosed()) {
            managed.resolveClosed();
            return;
        }
        await Promise.race([
            managed.closedPromise,
            new Promise((resolve) => setTimeout(resolve, timeoutMs)),
        ]);
    }
    removeFolderSafe(targetDir) {
        const resolved = node_path_1.default.resolve(targetDir);
        const rootWithSep = node_path_1.default.resolve(this.accountsRootDir) + node_path_1.default.sep;
        if (!resolved.startsWith(rootWithSep)) {
            this.callbacks.onLog('error', 'Refused to delete folder outside accounts root directory.');
            return;
        }
        if (node_fs_1.default.existsSync(resolved)) {
            node_fs_1.default.rmSync(resolved, { recursive: true, force: true });
        }
    }
}
exports.TelegramAccountManager = TelegramAccountManager;
//# sourceMappingURL=manager.js.map