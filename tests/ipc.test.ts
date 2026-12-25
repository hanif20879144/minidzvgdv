import { describe, expect, it } from 'vitest';
import {
  authCodeSchema,
  deleteAllDataSchema,
  emailAddressSchema,
  emailCodeSchema,
  logoutAccountSchema,
  passwordSchema,
  phoneNumberSchema,
  saveCredentialsSchema,
} from '../src/shared/ipc';

describe('IPC Zod validation schemas', () => {
  it('validates api_id and api_hash strictly', () => {
    const valid = saveCredentialsSchema.safeParse({
      apiId: '12345678',
      apiHash: '0123456789abcdef0123456789ABCDEF',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.apiId).toBe(12345678);
      expect(valid.data.apiHash).toBe('0123456789abcdef0123456789abcdef');
    }

    expect(saveCredentialsSchema.safeParse({ apiId: 'abc', apiHash: '0123' }).success).toBe(false);
    expect(
      saveCredentialsSchema.safeParse({
        apiId: '12345',
        apiHash: 'not-a-hex-hash-00000000000000000',
      }).success,
    ).toBe(false);
  });

  it('validates international phone numbers, auth codes, 2FA password, and email', () => {
    const phone = phoneNumberSchema.safeParse({ phoneNumber: '+880 1712-345678' });
    expect(phone.success).toBe(true);
    if (phone.success) {
      expect(phone.data.phoneNumber).toBe('+8801712345678');
    }
    expect(phoneNumberSchema.safeParse({ phoneNumber: '01712345678' }).success).toBe(false);

    expect(authCodeSchema.safeParse({ code: '12345' }).success).toBe(true);
    expect(authCodeSchema.safeParse({ code: '12a' }).success).toBe(false);

    expect(passwordSchema.safeParse({ password: '' }).success).toBe(false);
    expect(passwordSchema.safeParse({ password: 'strong-pass-value' }).success).toBe(true);

    expect(emailAddressSchema.safeParse({ emailAddress: 'owner@example.com' }).success).toBe(true);
    expect(emailAddressSchema.safeParse({ emailAddress: 'invalid-email' }).success).toBe(false);

    expect(emailCodeSchema.safeParse({ code: 'AB1234' }).success).toBe(true);
  });

  it('requires explicit confirmation for logout and full local data wipe', () => {
    expect(logoutAccountSchema.safeParse({ accountId: 'acc_1', confirmed: false }).success).toBe(false);
    expect(logoutAccountSchema.safeParse({ accountId: 'acc_1', confirmed: true }).success).toBe(true);
    expect(deleteAllDataSchema.safeParse({ confirmationText: 'delete' }).success).toBe(false);
    expect(
      deleteAllDataSchema.safeParse({ confirmationText: 'DELETE ALL LOCAL DATA' }).success,
    ).toBe(true);
  });
});
