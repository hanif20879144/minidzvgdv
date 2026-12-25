import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';
import { maskApiId } from '../shared/domain';
import type { CredentialStatus } from '../shared/types';

export interface StoredTelegramCredentials {
  apiId: number;
  apiHash: string;
  updatedAt: string;
}

export class EncryptionUnavailableError extends Error {
  constructor() {
    super(
      'Operating system secure encryption (safeStorage) is unavailable. Refusing to store Telegram credentials or database keys in plain text.',
    );
    this.name = 'EncryptionUnavailableError';
  }
}

export class CredentialStore {
  private readonly credentialsFilePath: string;

  constructor(userDataDir: string) {
    this.credentialsFilePath = path.join(userDataDir, 'credentials.enc');
  }

  isEncryptionAvailable(): boolean {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  getStatus(): CredentialStatus {
    const encryptionAvailable = this.isEncryptionAvailable();
    if (!encryptionAvailable) {
      return {
        configured: false,
        encryptionAvailable: false,
        apiIdMasked: null,
        updatedAt: null,
        reason:
          'OS credential encryption is unavailable on this system. Plain-text storage is disabled.',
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
      apiIdMasked: maskApiId(loaded.apiId),
      updatedAt: loaded.updatedAt,
    };
  }

  save(apiId: number, apiHash: string): CredentialStatus {
    if (!this.isEncryptionAvailable()) {
      throw new EncryptionUnavailableError();
    }
    const payload: StoredTelegramCredentials = {
      apiId,
      apiHash: apiHash.toLowerCase(),
      updatedAt: new Date().toISOString(),
    };
    const encrypted = safeStorage.encryptString(JSON.stringify(payload));
    const dir = path.dirname(this.credentialsFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.credentialsFilePath}.tmp`;
    fs.writeFileSync(tmpPath, encrypted, { mode: 0o600 });
    fs.renameSync(tmpPath, this.credentialsFilePath);
    return this.getStatus();
  }

  load(): StoredTelegramCredentials | null {
    if (!this.isEncryptionAvailable()) {
      return null;
    }
    if (!fs.existsSync(this.credentialsFilePath)) {
      return null;
    }
    const buf = fs.readFileSync(this.credentialsFilePath);
    const decrypted = safeStorage.decryptString(buf);
    const parsed: unknown = JSON.parse(decrypted);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'apiId' in parsed &&
      'apiHash' in parsed &&
      'updatedAt' in parsed &&
      typeof parsed.apiId === 'number' &&
      typeof parsed.apiHash === 'string' &&
      typeof parsed.updatedAt === 'string'
    ) {
      return {
        apiId: parsed.apiId,
        apiHash: parsed.apiHash,
        updatedAt: parsed.updatedAt,
      };
    }
    throw new Error('Stored credentials file is corrupted.');
  }

  clear(): CredentialStatus {
    if (fs.existsSync(this.credentialsFilePath)) {
      fs.unlinkSync(this.credentialsFilePath);
    }
    return this.getStatus();
  }

  getOrCreateAccountDbKey(accountDir: string): string {
    if (!this.isEncryptionAvailable()) {
      throw new EncryptionUnavailableError();
    }
    const keyFile = path.join(accountDir, 'dbkey.enc');
    if (fs.existsSync(keyFile)) {
      const encrypted = fs.readFileSync(keyFile);
      return safeStorage.decryptString(encrypted);
    }
    const rawKey = crypto.randomBytes(32).toString('base64');
    fs.mkdirSync(accountDir, { recursive: true });
    const encrypted = safeStorage.encryptString(rawKey);
    const tmpPath = `${keyFile}.tmp`;
    fs.writeFileSync(tmpPath, encrypted, { mode: 0o600 });
    fs.renameSync(tmpPath, keyFile);
    return rawKey;
  }
}
