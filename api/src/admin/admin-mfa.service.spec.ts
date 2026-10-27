import * as bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { AdminMfaService, generateTotpCode } from './admin-mfa.service';

describe('AdminMfaService', () => {
  it('requires password reauthentication, enables TOTP, and issues one-time recovery codes', async () => {
    const state: any = {
      id: 'admin-1',
      email: 'admin@example.test',
      role: Role.ADMIN,
      passwordHash: await bcrypt.hash('correct horse battery', 4),
      adminMfaEnabledAt: null,
      adminMfaSecretEncrypted: null,
    };
    const recoveryCreateMany = jest.fn().mockResolvedValue({ count: 10 });
    const auditCreate = jest.fn().mockResolvedValue({});
    const prisma: any = {
      user: {
        findUnique: jest.fn().mockImplementation(async () => ({ ...state })),
        updateMany: jest.fn().mockImplementation(async ({ data }: any) => { Object.assign(state, data); return { count: 1 }; }),
      },
      $transaction: jest.fn().mockImplementation(async (callback: any) => callback({
        user: { updateMany: jest.fn().mockImplementation(async ({ data }: any) => { Object.assign(state, data); return { count: 1 }; }) },
        adminMfaRecoveryCode: { createMany: recoveryCreateMany },
        auditEvent: { create: auditCreate },
      })),
      adminMfaRecoveryCode: { findMany: jest.fn(), updateMany: jest.fn() },
      auditEvent: { create: auditCreate },
    };
    const jwt = { signAsync: jest.fn().mockResolvedValue('short-lived-admin-mfa-token') } as any;
    const config = { get: (key: string) => key === 'ADMIN_MFA_ENCRYPTION_KEY' ? 'test-only-admin-mfa-encryption-key-32' : key === 'BANK_ENCRYPTION_KEY' ? 'test-only-bank-encryption-key-32' : undefined, getOrThrow: () => 'test-only-bank-encryption-key-32' } as any;
    const service = new AdminMfaService(prisma, config, jwt);

    await expect(service.setup('admin-1', 'wrong password')).rejects.toThrow('Current password is incorrect');
    const setup = await service.setup('admin-1', 'correct horse battery');
    expect(setup.otpauthUrl).toContain('otpauth://totp/');
    expect(setup.secret).toBeTruthy();
    expect(state.adminMfaSecretEncrypted).not.toContain(setup.secret);

    const enabled = await service.enable('admin-1', generateTotpCode(setup.secret));
    expect(enabled.enabled).toBe(true);
    expect(enabled.recoveryCodes).toHaveLength(10);
    expect(state.adminMfaEnabledAt).toBeInstanceOf(Date);
    expect(recoveryCreateMany).toHaveBeenCalledTimes(1);

    const verified = await service.verify('admin-1', generateTotpCode(setup.secret));
    expect(verified).toEqual({ mfaToken: 'short-lived-admin-mfa-token', expiresInSeconds: 300 });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 'admin-1', scope: 'admin:mfa' },
      { expiresIn: '5m', issuer: 'haus-pro', audience: 'haus-admin' },
    );
  });
});
