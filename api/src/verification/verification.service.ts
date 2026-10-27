import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DistributedCron } from '../common/scheduler/distributed-cron.decorator';
import {
  Prisma,
  VerificationAssetKind,
  VerificationStatus,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { UploadsService } from '../uploads/uploads.service';
import { DeliveryService } from '../delivery/delivery.service';
import * as bcrypt from 'bcryptjs';

/**
 * Handles the professional verification lifecycle:
 *
 *   create      → lazily ensure a Verification row exists for the user
 *   phoneOtp    → verify the user's phone using a hashed, expiring delivered OTP
 *   asset       → attach an ID or selfie asset
 *   submit      → mark the verification as pending admin review
 *   mine        → return the user's current verification + assets
 *
 * Rules:
 *  - A user whose profile is already VERIFIED cannot re-submit or re-upload.
 *  - Same-role / same-state writes are idempotent (safe to retry).
 */

const ID_ASSET_KINDS: VerificationAssetKind[] = [
  VerificationAssetKind.ID,
  VerificationAssetKind.ID_FRONT,
  VerificationAssetKind.ID_BACK,
];

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);
  constructor(private readonly prisma: PrismaService, private readonly uploads: UploadsService, private readonly delivery: DeliveryService, private readonly config: ConfigService) {}

  /**
   * Delete identity documents and selfies only after a reviewed decision has
   * exceeded the configured retention period. Pending reviews are never purged.
   * If any object deletion fails, retain the database references and retry later.
   */
  @DistributedCron('0 15 3 * * *', 'verification.purge-expired-assets')
  async purgeExpiredVerificationAssets() {
    const retentionDays = this.config.get<number>('VERIFICATION_ASSET_RETENTION_DAYS', 365);
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60_000);
    const candidates = await this.prisma.verification.findMany({
      where: {
        status: { in: [VerificationStatus.VERIFIED, VerificationStatus.REJECTED] },
        reviewedAt: { not: null, lt: cutoff },
        OR: [
          { idAssetUrl: { not: null } },
          { selfieAssetUrl: { not: null } },
          { assets: { some: {} } },
        ],
      },
      include: { assets: true },
      orderBy: { reviewedAt: 'asc' },
      take: 25,
    });

    for (const verification of candidates) {
      const paths = [...new Set([
        verification.idAssetUrl,
        verification.selfieAssetUrl,
        ...verification.assets.map((asset) => asset.url),
      ].filter((value): value is string => Boolean(value)))];
      let allDeleted = true;
      for (const path of paths) {
        try {
          await this.uploads.deleteManagedUpload(path);
        } catch (error) {
          allDeleted = false;
          this.logger.error(`verification.retention.delete_failed verificationId=${verification.id} errorType=${error instanceof Error ? error.name : 'Unknown'}`);
        }
      }
      if (!allDeleted) continue;

      await this.prisma.$transaction(async (tx) => {
        await tx.verificationAsset.deleteMany({ where: { verificationId: verification.id } });
        await tx.verification.update({
          where: { id: verification.id },
          data: { idAssetUrl: null, selfieAssetUrl: null },
        });
        await tx.auditEvent.create({
          data: {
            userId: verification.userId,
            action: 'VERIFICATION_ASSETS_PURGED_BY_RETENTION_POLICY',
            resourceType: 'Verification',
            resourceId: verification.id,
            metadata: { retentionDays, deletedAssetCount: paths.length },
          },
        });
      });
    }
    return { examined: candidates.length };
  }

  /* ------------------------------- reads ------------------------------- */

  async mine(userId: string) {
    const verification = await this.prisma.verification.findUnique({ where: { userId }, include: { assets: true } });
    return verification ? await this.withSignedAssets(verification) : null;
  }

  /* ------------------------------ create ------------------------------- */

  /**
   * Idempotently fetch or create the user's Verification row.
   * Safe to call from any other method without a race.
   */
  async create(userId: string) {
    const verification = await this.prisma.verification.upsert({
      where: { userId }, update: {}, create: { userId }, include: { assets: true },
    });
    return await this.withSignedAssets(verification);
  }

  private async withSignedAssets<T extends { idAssetUrl: string | null; selfieAssetUrl: string | null; assets?: Array<{ url: string }> }>(verification: T): Promise<T> {
    const [idAssetUrl, selfieAssetUrl, assets] = await Promise.all([
      verification.idAssetUrl ? this.uploads.signedUrl(verification.idAssetUrl) : Promise.resolve(null),
      verification.selfieAssetUrl ? this.uploads.signedUrl(verification.selfieAssetUrl) : Promise.resolve(null),
      verification.assets ? Promise.all(verification.assets.map(async (asset) => ({ ...asset, url: await this.uploads.signedUrl(asset.url) }))) : Promise.resolve(undefined),
    ]);
    return ({ ...verification, idAssetUrl, selfieAssetUrl, ...(assets ? { assets } : {}) } as T);
  }

  /* --------------------------- phone verification ---------------------- */

  async phoneOtp(userId: string, code: string) {
    await this.ensureNotVerified(userId);
    if (!/^\d{6}$/.test(code)) throw new BadRequestException('Enter the 6-digit verification code');
    const now = new Date();
    const record = await this.prisma.phoneOtpCode.findFirst({
      where: { userId, consumedAt: null, verifiedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' },
    });
    if (!record || record.attempts >= 5) throw new BadRequestException('Code is invalid or expired. Request a new code.');
    const valid = await bcrypt.compare(code, record.codeHash);
    if (!valid) {
      const attempted = await this.prisma.phoneOtpCode.updateMany({ where: { id: record.id, attempts: { lt: 5 }, consumedAt: null, verifiedAt: null, expiresAt: { gt: now } }, data: { attempts: { increment: 1 } } });
      if (!attempted.count) throw new BadRequestException('Code is invalid or expired. Request a new code.');
      throw new BadRequestException('Code is invalid or expired. Request a new code.');
    }
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.phoneOtpCode.updateMany({ where: { id: record.id, consumedAt: null, verifiedAt: null, expiresAt: { gt: now }, attempts: { lt: 5 } }, data: { verifiedAt: now, consumedAt: now } });
      if (!claimed.count) throw new BadRequestException('Code is invalid or expired. Request a new code.');
      await tx.verification.upsert({ where: { userId }, update: { phoneVerified: true }, create: { userId, phoneVerified: true } });
      await tx.auditEvent.create({ data: { userId, action: 'PHONE_VERIFIED', resourceType: 'Verification', resourceId: record.id } });
    });
    return { verified: true };
  }

  async resendPhoneOtp(userId: string) {
    await this.ensureNotVerified(userId);
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } });
    if (!user?.phone) throw new BadRequestException('Add a phone number to your profile before verifying it');
    if (!/^\+[1-9]\d{7,14}$/.test(user.phone)) throw new BadRequestException('Phone number must be saved in international E.164 format, for example +27821234567');
    const now = new Date();
    const prefix = user.phone.slice(0, Math.min(6, user.phone.length));
    const prefixRecent = await this.prisma.phoneOtpCode.count({ where: { phone: { startsWith: prefix }, createdAt: { gt: new Date(now.getTime() - 60 * 60_000) } } });
    if (prefixRecent >= 20) throw new BadRequestException('SMS verification requests for this destination range are temporarily limited. Try again later.');
    const recent = await this.prisma.phoneOtpCode.count({ where: { userId, createdAt: { gt: new Date(now.getTime() - 60 * 60_000) } } });
    if (recent >= 5) throw new BadRequestException('Too many verification codes requested. Try again later.');
    const latest = await this.prisma.phoneOtpCode.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
    if (latest && now.getTime() - latest.createdAt.getTime() < 60_000) throw new BadRequestException('Please wait before requesting another code');
    await this.create(userId);
    const code = this.delivery.generateOtp();
    const codeHash = await bcrypt.hash(code, 10);
    await this.prisma.phoneOtpCode.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: now } });
    await this.prisma.phoneOtpCode.create({ data: { userId, phone: user.phone, codeHash, expiresAt: new Date(now.getTime() + 10 * 60_000) } });
    try {
      await this.delivery.sendSms(user.phone, `Your Haus Pro verification code is ${code}. It expires in 10 minutes. Do not share this code.`);
    } catch (error) {
      await this.prisma.phoneOtpCode.updateMany({ where: { userId, consumedAt: null }, data: { consumedAt: new Date() } });
      throw error;
    }
    // The OTP is never returned in the response unless the operator explicitly
    // opts in for a non-production environment (delivery is suppressed in dev).
    return { accepted: true, ...(this.developmentOtpExposed() ? { developmentCode: code } : {}) };
  }

  private configDevelopment() { return ['development', 'test'].includes(process.env.NODE_ENV || ''); }

  private developmentOtpExposed() { return this.configDevelopment() && process.env.DEV_EXPOSE_OTP === 'true'; }

  /* ------------------------------ assets ------------------------------- */

  async asset(
    userId: string,
    kind: VerificationAssetKind,
    url: string,
  ) {
    await this.ensureNotVerified(userId);

    const v = await this.create(userId);
    const isIdAsset = ID_ASSET_KINDS.includes(kind);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existingAssets = await tx.verificationAsset.count({
          where: { verificationId: v.id, ...(isIdAsset ? { kind: { in: [VerificationAssetKind.ID, VerificationAssetKind.ID_FRONT, VerificationAssetKind.ID_BACK] } } : { kind }) },
        });
        const maxAssets = isIdAsset ? 2 : 3;
        if (existingAssets >= maxAssets) throw new BadRequestException(`Maximum ${maxAssets} ${isIdAsset ? 'identity document' : kind.toLowerCase()} assets allowed`);
        if (isIdAsset && kind !== VerificationAssetKind.ID && await tx.verificationAsset.count({ where: { verificationId: v.id, kind } }) > 0) {
          throw new BadRequestException(`The ${kind === VerificationAssetKind.ID_FRONT ? 'front' : 'back'} of the identity document has already been uploaded`);
        }
        await tx.verificationAsset.create({ data: { verificationId: v.id, kind, url } });
        const data: Prisma.VerificationUpdateInput = isIdAsset ? { idAssetUrl: url } : { selfieAssetUrl: url };
        return tx.verification.update({ where: { id: v.id }, data });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 10000 });
    } catch (error: any) {
      if (error?.code === 'P2034') throw new ConflictException('Verification uploads changed concurrently. Refresh and retry.');
      throw error;
    }
  }

  /* ------------------------------ submit ------------------------------- */

  async submit(userId: string, skills: string[]) {
    await this.ensureNotVerified(userId);

    const v = await this.create(userId);
    const [user, fresh] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }),
      this.prisma.verification.findUnique({ where: { userId }, include: { assets: true } }),
    ]);

    const hasId = Boolean(
      fresh?.idAssetUrl ||
      fresh?.assets.some((asset) => ID_ASSET_KINDS.includes(asset.kind)),
    );
    const hasSelfie = Boolean(fresh?.selfieAssetUrl || fresh?.assets.some((asset) => asset.kind === VerificationAssetKind.SELFIE));
    if (!hasId || !hasSelfie || !user?.phone || !fresh?.phoneVerified) {
      throw new BadRequestException('Upload an identity document and selfie, add a phone number, and verify that phone before submitting for review');
    }
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.update({ where: { userId }, data: { skills, verificationStatus: VerificationStatus.PENDING_REVIEW } });
      const result = await tx.verification.update({ where: { id: v.id }, data: { status: VerificationStatus.PENDING_REVIEW, submittedAt: new Date() } });
      await tx.auditEvent.create({ data: { userId, action: 'VERIFICATION_SUBMITTED', resourceType: 'Verification', resourceId: v.id, metadata: { idProvided: hasId, selfieProvided: hasSelfie, phoneVerified: fresh.phoneVerified } } });
      return { verification: result, profile };
    });
  }

  /* ------------------------------ helpers ------------------------------ */

  /**
   * Throws if the user's profile is already VERIFIED.
   * Called by every mutating method to prevent re-verification.
   *
   * Silent (no throw) when the profile row is missing — the caller
   * will fail on the next step if the user genuinely has no profile.
   */
  private async ensureNotVerified(userId: string): Promise<void> {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { verificationStatus: true },
    });

    if (profile?.verificationStatus === VerificationStatus.VERIFIED) {
      throw new BadRequestException('Your account is already verified.');
    }
  }
}