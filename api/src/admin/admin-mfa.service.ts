import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_MS = 30_000;

function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(secret: string): Buffer {
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const character of secret.replace(/=+$/g, '').toUpperCase()) {
    const digit = BASE32.indexOf(character);
    if (digit < 0) throw new BadRequestException('Invalid administrator MFA secret');
    value = (value << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function generateTotpCode(secret: string, now = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / TOTP_PERIOD_MS)));
  const digest = createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = (((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)) >>> 0;
  return String(binary % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(secret: string, candidate: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(candidate)) return false;
  const supplied = Buffer.from(candidate);
  for (const window of [-1, 0, 1]) {
    const expected = Buffer.from(generateTotpCode(secret, now + window * TOTP_PERIOD_MS));
    if (supplied.length === expected.length && timingSafeEqual(supplied, expected)) return true;
  }
  return false;
}

@Injectable()
export class AdminMfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  async setup(adminId: string, currentPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, email: true, role: true, passwordHash: true, adminMfaEnabledAt: true },
    });
    if (!user || user.role !== Role.ADMIN) throw new ForbiddenException('Administrator access required');
    if (user.adminMfaEnabledAt) throw new ConflictException('Administrator MFA is already enabled; use the recovery procedure to replace it');
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new UnauthorizedException('Current password is incorrect');

    const secret = encodeBase32(randomBytes(20));
    const encrypted = this.encryptSecret(secret, adminId);
    const stored = await this.prisma.user.updateMany({
      where: { id: adminId, role: Role.ADMIN, adminMfaEnabledAt: null },
      data: { adminMfaSecretEncrypted: encrypted },
    });
    if (!stored.count) throw new ConflictException('Administrator MFA setup changed concurrently; retry setup');

    const label = encodeURIComponent(`HausPro:${user.email}`);
    const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=HausPro&algorithm=SHA1&digits=6&period=30`;
    return { secret, otpauthUrl, algorithm: 'SHA1', digits: 6, periodSeconds: 30 };
  }

  async enable(adminId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true, adminMfaSecretEncrypted: true, adminMfaEnabledAt: true },
    });
    if (!user || user.role !== Role.ADMIN) throw new ForbiddenException('Administrator access required');
    if (user.adminMfaEnabledAt) throw new ConflictException('Administrator MFA is already enabled');
    if (!user.adminMfaSecretEncrypted) throw new BadRequestException('Start MFA setup before enabling it');

    const secret = this.decryptSecret(user.adminMfaSecretEncrypted, adminId);
    if (!verifyTotpCode(secret, code)) throw new UnauthorizedException('Invalid or expired authenticator code');

    const recoveryCodes = Array.from({ length: 10 }, () => randomBytes(8).toString('hex').toUpperCase());
    const recoveryCodeHashes = await Promise.all(recoveryCodes.map((value) => bcrypt.hash(value, 10)));
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.user.updateMany({
        where: {
          id: adminId,
          role: Role.ADMIN,
          adminMfaEnabledAt: null,
          adminMfaSecretEncrypted: user.adminMfaSecretEncrypted,
        },
        data: { adminMfaEnabledAt: new Date() },
      });
      if (!claimed.count) throw new ConflictException('Administrator MFA setup changed concurrently; retry');
      await tx.adminMfaRecoveryCode.createMany({
        data: recoveryCodeHashes.map((codeHash) => ({ userId: adminId, codeHash })),
      });
      await tx.auditEvent.create({
        data: { userId: adminId, action: 'ADMIN_MFA_ENABLED', resourceType: 'User', resourceId: adminId, metadata: { recoveryCodeCount: recoveryCodes.length } },
      });
    });
    return { enabled: true, recoveryCodes };
  }

  async verify(adminId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true, adminMfaSecretEncrypted: true, adminMfaEnabledAt: true },
    });
    if (!user || user.role !== Role.ADMIN || !user.adminMfaEnabledAt || !user.adminMfaSecretEncrypted) {
      throw new ForbiddenException('Administrator MFA must be enabled before verification');
    }

    let method: 'totp' | 'recovery_code' = 'totp';
    const secret = this.decryptSecret(user.adminMfaSecretEncrypted, adminId);
    if (!verifyTotpCode(secret, code)) {
      const normalized = code.trim().replace(/-/g, '').toUpperCase();
      if (!/^[A-F0-9]{16}$/.test(normalized)) throw new UnauthorizedException('Invalid or expired administrator MFA code');
      const recoveryCodes = await this.prisma.adminMfaRecoveryCode.findMany({
        where: { userId: adminId, usedAt: null },
        select: { id: true, codeHash: true },
        take: 10,
      });
      let match: { id: string; codeHash: string } | undefined;
      for (const item of recoveryCodes) {
        if (await bcrypt.compare(normalized, item.codeHash)) { match = item; break; }
      }
      if (!match) throw new UnauthorizedException('Invalid or expired administrator MFA code');
      const consumed = await this.prisma.adminMfaRecoveryCode.updateMany({
        where: { id: match.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (!consumed.count) throw new UnauthorizedException('This recovery code has already been used');
      method = 'recovery_code';
    }

    await this.prisma.auditEvent.create({
      data: { userId: adminId, action: 'ADMIN_MFA_VERIFIED', resourceType: 'AdminMfa', resourceId: adminId, metadata: { method } },
    });
    const token = await this.jwt.signAsync(
      { sub: adminId, scope: 'admin:mfa' },
      { expiresIn: '5m', issuer: 'haus-pro', audience: 'haus-admin' },
    );
    return { mfaToken: token, expiresInSeconds: 300 };
  }

  private encryptionKey(): Buffer {
    const key = this.config.get<string>('ADMIN_MFA_ENCRYPTION_KEY') || this.config.getOrThrow<string>('BANK_ENCRYPTION_KEY');
    return createHash('sha256').update(key).digest();
  }

  private encryptSecret(secret: string, userId: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    cipher.setAAD(Buffer.from(userId));
    const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return [iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ciphertext.toString('base64url')].join('.');
  }

  private decryptSecret(value: string, userId: string): string {
    try {
      const [ivValue, tagValue, ciphertextValue] = value.split('.');
      if (!ivValue || !tagValue || !ciphertextValue) throw new Error('invalid encrypted secret');
      const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(), Buffer.from(ivValue, 'base64url'));
      decipher.setAAD(Buffer.from(userId));
      decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(ciphertextValue, 'base64url')), decipher.final()]).toString('utf8');
    } catch {
      throw new UnauthorizedException('Administrator MFA secret cannot be decrypted; contact the system administrator');
    }
  }
}
