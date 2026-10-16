import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class BankService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  private key(secret?: string): Buffer {
    const configured = secret || this.config.get<string>('BANK_ENCRYPTION_KEY');
    if (!configured || configured.length < 32) throw new Error('BANK_ENCRYPTION_KEY must be configured with at least 32 characters');
    if (!secret && configured === this.config.get<string>('JWT_SECRET')) throw new Error('BANK_ENCRYPTION_KEY must be different from JWT_SECRET');
    return createHash('sha256').update(configured).digest();
  }

  private enc(value: string): string {
    const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return `${iv.toString('base64')}.${cipher.getAuthTag().toString('base64')}.${encrypted.toString('base64')}`;
  }

  dec(value: string): string {
    const [ivText, tagText, encryptedText] = value.split('.');
    if (!ivText || !tagText || !encryptedText) throw new Error('Invalid encrypted bank-account payload');
    const decryptWith = (key: Buffer) => {
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64'));
      decipher.setAuthTag(Buffer.from(tagText, 'base64'));
      return Buffer.concat([decipher.update(Buffer.from(encryptedText, 'base64')), decipher.final()]).toString('utf8');
    };
    try { return decryptWith(this.key()); }
    catch (error) {
      // Transitional read-only fallback for development rows encrypted before the
      // dedicated key was introduced. New writes never use JWT_SECRET. Remove after
      // bank-account ciphertexts have been re-encrypted under BANK_ENCRYPTION_KEY.
      const legacy = this.config.get<string>('JWT_SECRET');
      if (legacy && legacy.length >= 32 && legacy !== this.config.get<string>('BANK_ENCRYPTION_KEY')) {
        try { return decryptWith(createHash('sha256').update(legacy).digest()); } catch { /* report original decryption error below */ }
      }
      throw error;
    }
  }

  async get(userId: string) {
    const account = await this.prisma.bankAccount.findUnique({ where: { userId } });
    if (!account) return null;
    return { id: account.id, userId: account.userId, accountHolder: account.accountHolder, bankName: account.bankName,
      accountNumber: '••••' + account.accountNumberLast4, accountNumberLast4: account.accountNumberLast4,
      branchCode: account.branchCode, accountType: account.accountType, accountTypeConfirmedAt: account.accountTypeConfirmedAt,
      payoutHoldUntil: account.payoutHoldUntil, createdAt: account.createdAt, updatedAt: account.updatedAt };
  }

  async save(userId: string, d: { accountHolder: string; bankName: string; accountNumber?: string; branchCode: string; accountType?: string; currentPassword?: string }) {
    const accountHolder = d.accountHolder.trim(); const bankName = d.bankName.trim();
    const accountNumber = (d.accountNumber || '').trim(); const branchCode = d.branchCode.trim();
    const accountType = d.accountType || 'current';
    if (accountHolder.length < 2 || bankName.length < 2) throw new BadRequestException('Account holder and bank name are required');
    if (!['current', 'savings', 'transmission'].includes(accountType)) throw new BadRequestException('Unsupported bank account type');
    if (accountNumber && !/^\d{6,20}$/.test(accountNumber)) throw new BadRequestException('Account number must contain 6–20 digits');
    const [existing, user] = await Promise.all([
      this.prisma.bankAccount.findUnique({ where: { userId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, phone: true, passwordHash: true, profile: { select: { fullName: true } } } }),
    ]);
    if (!user) throw new ForbiddenException('Authenticated user was not found');
    if (user.profile?.fullName && user.profile.fullName.trim().toLocaleLowerCase() !== accountHolder.toLocaleLowerCase()) {
      throw new BadRequestException('Account holder name must match your verified profile name. Update your verification profile or contact support if your bank account uses a different legal name.');
    }
    if (existing) {
      if (!d.currentPassword || !(await bcrypt.compare(d.currentPassword, user.passwordHash))) throw new ForbiddenException('Enter your current password to change payout bank details');
      if (!accountNumber && !existing.accountNumberEncrypted) throw new BadRequestException('Existing account number is unavailable; enter it again');
    } else if (!accountNumber) throw new BadRequestException('Account number is required when adding a payout account');

    // Record the account-type confirmation, but keep payouts blocked by the 72-hour
    // cooling-off timestamp after any account edit.
    const changedAt = new Date(); const payoutHoldUntil = new Date(changedAt.getTime() + 72 * 60 * 60_000);
    const encrypted = accountNumber ? this.enc(accountNumber) : existing!.accountNumberEncrypted;
    const last4 = accountNumber ? accountNumber.slice(-4) : existing!.accountNumberLast4;
    const result = await this.prisma.$transaction(async (tx) => {
      const account = await tx.bankAccount.upsert({
        where: { userId },
        update: { accountHolder, bankName, accountNumberLast4: last4, accountNumberEncrypted: encrypted, branchCode, accountType, accountTypeConfirmedAt: changedAt, lastChangedAt: changedAt, payoutHoldUntil },
        create: { userId, accountHolder, bankName, accountNumberLast4: last4, accountNumberEncrypted: encrypted, branchCode, accountType, accountTypeConfirmedAt: changedAt, lastChangedAt: changedAt, payoutHoldUntil },
      });
      await tx.auditEvent.create({ data: { userId, action: 'PAYOUT_BANK_ACCOUNT_UPDATED', resourceType: 'BankAccount', resourceId: account.id,
        metadata: { bankName, accountNumberLast4: last4, branchCode, accountType, accountNumberChanged: Boolean(accountNumber), payoutHoldUntil: payoutHoldUntil.toISOString() } } });
      // Alert the previously registered contacts, not just the newly submitted bank data.
      const oldContactBody = 'Your Haus Pro payout bank details were changed. Payouts are paused for 72 hours. If you did not make this change, reset your password and contact support immediately.';
      if (existing && user.email) await tx.notificationOutbox.create({ data: { userId, channel: 'EMAIL', destination: user.email, template: 'bank-details-changed', payload: { subject: 'Haus Pro payout bank details changed', text: oldContactBody, html: `<p>${oldContactBody}</p>` } } });
      if (existing && user.phone) await tx.notificationOutbox.create({ data: { userId, channel: 'SMS', destination: user.phone, template: 'bank-details-changed', payload: { message: oldContactBody } } });
      return account;
    });
    return { id: result.id, userId: result.userId, accountHolder: result.accountHolder, bankName: result.bankName,
      accountNumber: '••••' + result.accountNumberLast4, accountNumberLast4: result.accountNumberLast4,
      branchCode: result.branchCode, accountType: result.accountType, accountTypeConfirmedAt: result.accountTypeConfirmedAt,
      payoutHoldUntil: result.payoutHoldUntil, createdAt: result.createdAt, updatedAt: result.updatedAt };
  }
}
