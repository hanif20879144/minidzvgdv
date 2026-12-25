"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CredentialStore = exports.EncryptionUnavailableError = void 0;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const domain_1 = require("../shared/domain");
class EncryptionUnavailableError extends Error {
    constructor() {
        super('Operating system secure encryption (safeStorage) is unavailable. Refusing to store Telegram credentials or database keys in plain text.');
        this.name = 'EncryptionUnavailableError';
    }
}
exports.EncryptionUnavailableError = EncryptionUnavailableError;
class CredentialStore {
    credentialsFilePath;
    constructor(userDataDir) {
        this.credentialsFilePath = node_path_1.default.join(userDataDir, 'credentials.enc');
    }
    isEncryptionAvailable() {
        try {
            return electron_1.safeStorage.isEncryptionAvailable();
        }
        catch {
            return false;
        }
    }
    getStatus() {
        const encryptionAvailable = this.isEncryptionAvailable();
        if (!encryptionAvailable) {
            return {
                configured: false,
                encryptionAvailable: false,
                apiIdMasked: null,
                updatedAt: null,
                reason: 'OS credential encryption is unavailable on this system. Plain-text storage is disabled.',
            };
        }
        const loaded = this.load();
        if (!loaded) {
            return {
                configured: false,
                encryptionAvailable: true,
                apiIdMasked: null,
                updatedAt: null,
            };
        }
        return {
            configured: true,
            encryptionAvailable: true,
            apiIdMasked: (0, domain_1.maskApiId)(loaded.apiId),
            updatedAt: loaded.updatedAt,
        };
    }
    save(apiId, apiHash) {
        if (!this.isEncryptionAvailable()) {
            throw new EncryptionUnavailableError();
        }
        const payload = {
            apiId,
            apiHash: apiHash.toLowerCase(),
            updatedAt: new Date().toISOString(),
        };
        const encrypted = electron_1.safeStorage.encryptString(JSON.stringify(payload));
        const dir = node_path_1.default.dirname(this.credentialsFilePath);
        node_fs_1.default.mkdirSync(dir, { recursive: true });
        const tmpPath = `${this.credentialsFilePath}.tmp`;
        node_fs_1.default.writeFileSync(tmpPath, encrypted, { mode: 0o600 });
        node_fs_1.default.renameSync(tmpPath, this.credentialsFilePath);
        return this.getStatus();
    }
    load() {
        if (!this.isEncryptionAvailable()) {
            return null;
        }
        if (!node_fs_1.default.existsSync(this.credentialsFilePath)) {
            return null;
        }
        const buf = node_fs_1.default.readFileSync(this.credentialsFilePath);
        const decrypted = electron_1.safeStorage.decryptString(buf);
        const parsed = JSON.parse(decrypted);
        if (typeof parsed === 'object' &&
            parsed !== null &&
            'apiId' in parsed &&
            'apiHash' in parsed &&
            'updatedAt' in parsed &&
            typeof parsed.apiId === 'number' &&
            typeof parsed.apiHash === 'string' &&
            typeof parsed.updatedAt === 'string') {
            return {
                apiId: parsed.apiId,
                apiHash: parsed.apiHash,
                updatedAt: parsed.updatedAt,
            };
        }
        throw new Error('Stored credentials file is corrupted.');
    }
    clear() {
        if (node_fs_1.default.existsSync(this.credentialsFilePath)) {
            node_fs_1.default.unlinkSync(this.credentialsFilePath);
        }
        return this.getStatus();
    }
    getOrCreateAccountDbKey(accountDir) {
        if (!this.isEncryptionAvailable()) {
            throw new EncryptionUnavailableError();
        }
        const keyFile = node_path_1.default.join(accountDir, 'dbkey.enc');
        if (node_fs_1.default.existsSync(keyFile)) {
            const encrypted = node_fs_1.default.readFileSync(keyFile);
            return electron_1.safeStorage.decryptString(encrypted);
        }
        const rawKey = node_crypto_1.default.randomBytes(32).toString('base64');
        node_fs_1.default.mkdirSync(accountDir, { recursive: true });
        const encrypted = electron_1.safeStorage.encryptString(rawKey);
        const tmpPath = `${keyFile}.tmp`;
        node_fs_1.default.writeFileSync(tmpPath, encrypted, { mode: 0o600 });
        node_fs_1.default.renameSync(tmpPath, keyFile);
        return rawKey;
    }
}
exports.CredentialStore = CredentialStore;
//# sourceMappingURL=credentials.js.map