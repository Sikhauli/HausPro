import * as bcrypt from 'bcryptjs';
import { Role } from '@prisma/client';
import { BankService } from './bank.service';

describe('BankService Paystack account verification', () => {
  const prisma: any = {
    bankAccount: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn() },
    user: { findUnique: jest.fn() }, auditEvent: { create: jest.fn() },
    $transaction: jest.fn(async (callback: any) => callback(prisma)),
  };
  const paystack: any = {
    listSouthAfricanBanks: jest.fn().mockResolvedValue([{ name: 'Example Bank', code: '632005', enabled_for_verification: true }]),
    validateSouthAfricanAccount: jest.fn().mockResolvedValue({ verified: true, accountAcceptsCredits: true, accountHolderMatch: true, accountOpen: true, verificationMessage: 'Account is verified successfully' }),
    createSouthAfricanTransferRecipient: jest.fn().mockResolvedValue({ recipientCode: 'RCP_test123' }),
  };
  const config: any = { get: (key: string, fallback?: string) => ({
    PAYSTACK_MODE: 'test', PAYSTACK_ACCOUNT_VALIDATION_ENABLED: 'true', BANK_ENCRYPTION_KEY: 'test-bank-encryption-key-long-enough',
  }[key] ?? fallback) };
  let service: BankService;
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.bankAccount.findUnique.mockResolvedValue({ id: 'bank-1', userId: 'pro-1', accountHolder: 'Ann Bron', bankName: 'Old Bank', accountNumberLast4: '6789', accountNumberEncrypted: 'encrypted-account', accountType: 'current' });
    prisma.user.findUnique.mockResolvedValue({ role: Role.PRO, passwordHash: bcrypt.hashSync('CurrentPass123', 4) });
    prisma.bankAccount.updateMany.mockResolvedValue({ count: 1 });
    prisma.bankAccount.findUniqueOrThrow.mockResolvedValue({ id: 'bank-1', userId: 'pro-1', bankName: 'Example Bank', accountNumberLast4: '6789', paystackAccountVerifiedAt: new Date('2026-10-27T00:00:00.000Z') });
    service = new BankService(prisma, config, paystack);
    jest.spyOn(service, 'dec').mockReturnValue('0123456789');
  });
  it('creates a recipient and persists verification without storing identity-document numbers', async () => {
    const result = await service.verifyPaystackAccount('pro-1', { bankCode: '632005', holderType: 'personal', documentType: 'identityNumber', documentNumber: '1234567890123', currentPassword: 'CurrentPass123' });
    expect(result.verified).toBe(true);
    expect(paystack.validateSouthAfricanAccount).toHaveBeenCalledWith(expect.objectContaining({ bankCode: '632005', accountNumber: '0123456789', accountName: 'Ann Bron' }));
    expect(paystack.createSouthAfricanTransferRecipient).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ann Bron', accountNumber: '0123456789', bankCode: '632005' }));
    expect(prisma.bankAccount.updateMany.mock.calls[0][0].data.paystackRecipientCode).toBe('RCP_test123');
    expect(JSON.stringify(prisma.bankAccount.updateMany.mock.calls)).not.toContain('1234567890123');
    expect(JSON.stringify(prisma.auditEvent.create.mock.calls)).not.toContain('1234567890123');
  });
  it('fails closed if the account cannot accept credits', async () => {
    paystack.validateSouthAfricanAccount.mockResolvedValue({ verified: true, accountAcceptsCredits: false, accountHolderMatch: true, accountOpen: true, verificationMessage: 'Account does not accept credits' });
    await expect(service.verifyPaystackAccount('pro-1', { bankCode: '632005', holderType: 'personal', documentType: 'identityNumber', documentNumber: '1234567890123', currentPassword: 'CurrentPass123' })).rejects.toThrow('Account does not accept credits');
    expect(paystack.createSouthAfricanTransferRecipient).not.toHaveBeenCalled();
    expect(prisma.bankAccount.updateMany).not.toHaveBeenCalled();
  });
});
