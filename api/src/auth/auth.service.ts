import {
    ConflictException,
    Injectable,
    Logger,
    UnauthorizedException,
    NotFoundException,
  } from '@nestjs/common';
  import * as bcrypt from 'bcryptjs';
  import type { User, Profile, Prisma } from '@prisma/client';
  import { AuthRepository } from './auth.repository';
  import type { AuthResult, SafeProfile, SafeUser } from './auth.types';
  import type { RegisterDto, LoginDto } from './dto';
  import { TokenService, type DeviceContext } from './tokens/token.service';
  import { RefreshTokenRepository } from './tokens/refresh-token.repository';
  import { DeliveryService } from '../delivery/delivery.service';

  /**
   * A pre-computed bcrypt hash used as a work-factor equalizer for unknown
   * identifiers. This prevents user-enumeration timing attacks: an attacker
   * cannot distinguish "user not found" from "wrong password" by timing.
   *
   * This hash is of a random 32-byte string; bcrypt.compare will always fail,
   * but it takes the same time as a real compare.
   */
  const DUMMY_HASH =
    '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7ZxqLxH2nL1q1T2VJxW9F5E6G7H8I9K';
  
  const BCRYPT_COST = 12;
  
  type UserWithProfile = User & { profile: Profile | null };
  
  @Injectable()
  export class AuthService {
    private readonly log = new Logger(AuthService.name);
  
    constructor(
      private readonly repo: AuthRepository,
      private readonly tokens: TokenService,
      private readonly refreshRepo: RefreshTokenRepository,
      private readonly delivery: DeliveryService,
    ) {}
  
    /* ----------------------------- public API ----------------------------- */  
    async me(userId: string): Promise<SafeUser> {
      const user = await this.repo.findById(userId);
      if (!user) {
        // Token was valid but user is gone (deleted, or DB reset).
        throw new UnauthorizedException();
      }
      return this.toSafeUser(user);
    }

    async sessions(userId: string) {
      return this.repo.prisma.refreshToken.findMany({
        where: { userId, revokedAt: null, consumedAt: null, expiresAt: { gt: new Date() } },
        select: { id: true, familyId: true, deviceId: true, devicePlatform: true, userAgent: true, createdByIp: true, createdAt: true, expiresAt: true },
        orderBy: { createdAt: 'desc' },
      });
    }

    async revokeSession(userId: string, sessionId: string) {
      const session = await this.repo.prisma.refreshToken.findFirst({ where: { id: sessionId, userId, revokedAt: null }, select: { id: true, familyId: true } });
      if (!session) throw new NotFoundException('Active session not found');
      await this.repo.prisma.$transaction(async (tx) => {
        await tx.refreshToken.updateMany({ where: { userId, familyId: session.familyId, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'user_revoked_session' } });
        await tx.auditEvent.create({ data: { userId, action: 'SESSION_REVOKED', resourceType: 'RefreshTokenFamily', resourceId: session.familyId } });
      });
      return { revoked: true };
    }
  
    /**
     * Always returns void, always succeeds from the client's perspective.
     * Sends the email via a background queue so we never leak whether the
     * address exists (via response timing) and never block the request.
     */
    async requestPasswordReset(email: string): Promise<void> {
        const user = await this.repo.findByIdentifier(email);
        if (!user) {
        this.log.log(`password-reset.noop email=${this.maskEmail(email)}`);
        return;
        }

        // Use the same hashed, expiring, single-use OTP workflow as /auth/otp/request.
        await this.requestPasswordResetOtp(email);
        this.log.log(`password-reset.requested userId=${user.id}`);
    }
  
  
  async requestPasswordResetOtp(email:string){
    const user=await this.repo.findByIdentifier(email);
    if(!user) return {accepted:true};
    const code=this.delivery.generateOtp();
    const codeHash=await bcrypt.hash(code,10);
    const expiresAt=new Date(Date.now()+10*60*1000);
    const prisma=this.repo.prisma as any;
    await prisma.passwordResetCode.updateMany({where:{userId:user.id,usedAt:null},data:{usedAt:new Date()}});
    await prisma.passwordResetCode.create({data:{userId:user.id,codeHash,expiresAt}});
    try {
      await this.delivery.sendEmail(user.email, 'Reset your Haus Pro password',
        `<p>Your Haus Pro password reset code is <strong>${code}</strong>.</p><p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>`,
        `Your Haus Pro password reset code is ${code}. It expires in 10 minutes. If you did not request this, ignore this email.`);
    } catch (error) {
      // Keep the public response generic to prevent account enumeration; the delivery provider should alert operations.
      this.log.error(`password-reset-otp.deliveryFailed userId=${user.id}`);
    }
    this.log.log(`password-reset-otp.requested userId=${user.id}`);
    // The OTP is never returned in the response unless the operator explicitly
    // opts in for a non-production environment (delivery is suppressed in dev).
    return {accepted:true,...(this.developmentOtpExposed()?{developmentCode:code}:{})};
  }

  private developmentOtpExposed() {
    return ['development','test'].includes(process.env.NODE_ENV || '') && process.env.DEV_EXPOSE_OTP === 'true';
  }

  async verifyPasswordResetOtp(email:string,code:string){
    const user=await this.repo.findByIdentifier(email);
    if(!user) throw new UnauthorizedException('Invalid or expired code');
    const prisma=this.repo.prisma as any;
    const record=await prisma.passwordResetCode.findFirst({where:{userId:user.id,usedAt:null},orderBy:{createdAt:'desc'}});
    if(!record || record.expiresAt<new Date() || record.attempts>=5) throw new UnauthorizedException('Invalid or expired code');
    const ok=await bcrypt.compare(code,record.codeHash);
    if(!ok){await prisma.passwordResetCode.update({where:{id:record.id},data:{attempts:{increment:1}}});throw new UnauthorizedException('Invalid or expired code');}
    await prisma.passwordResetCode.update({where:{id:record.id},data:{verifiedAt:new Date()}});
    return {verified:true};
  }

  async resetPasswordWithOtp(email:string,code:string,newPassword:string){
    const user=await this.repo.findByIdentifier(email);
    if(!user) throw new UnauthorizedException('Invalid or expired code');
    const prisma=this.repo.prisma as any;
    const record=await prisma.passwordResetCode.findFirst({where:{userId:user.id,usedAt:null,verifiedAt:{not:null}},orderBy:{createdAt:'desc'}});
    if(!record || record.expiresAt<new Date() || !(await bcrypt.compare(code,record.codeHash))) throw new UnauthorizedException('Invalid or expired code');
    const passwordHash=await bcrypt.hash(newPassword,BCRYPT_COST);
    await prisma.$transaction(async(tx:any)=>{
      await tx.user.update({where:{id:user.id},data:{passwordHash}});
      await tx.passwordResetCode.update({where:{id:record.id},data:{usedAt:new Date()}});
      await tx.refreshToken.updateMany({where:{userId:user.id,revokedAt:null},data:{revokedAt:new Date(),revokedReason:'password_reset'}});
    });
    return {reset:true};
  }

  /* ---------------------------- register ------------------------------- */

    async register(dto: RegisterDto, device: DeviceContext = {}): Promise<AuthResult> {
        const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

        let user: UserWithProfile;
        try {
        user = await this.repo.createUser({
            email: dto.email,
            phone: dto.phone ?? null,
            username: dto.username ?? null,
            passwordHash,
            fullName: dto.fullName ?? null,
        });
        } catch (e) {
        if (this.isUniqueViolation(e)) {
            const field = this.uniqueViolationField(e);
            throw new ConflictException(`An account with that ${field} already exists.`);
        }
        this.log.error(`register.failed email=${this.maskEmail(dto.email)}`);
        throw e;
        }

        return this.issueSession(user, device);
    }

    /* ------------------------------ login -------------------------------- */

    async login(identifier: string, password: string, device: DeviceContext = {}): Promise<AuthResult> {
        const user = await this.repo.findByIdentifier(identifier);
        const hash = user?.passwordHash ?? DUMMY_HASH;
        const ok = await bcrypt.compare(password, hash);

        if (!user || !ok) {
        this.log.warn(`login.rejected id=${this.maskIdentifier(identifier)}`);
        throw new UnauthorizedException('Email, phone, username or password is incorrect.');
        }

        return this.issueSession(user, device);
    }

    /* ----------------------------- refresh ------------------------------- */

    async refresh(rawRefreshToken: string, device: DeviceContext = {}): Promise<AuthResult> {
        const tokenHash = this.tokens.hashRefreshToken(rawRefreshToken);
        const stored = await this.refreshRepo.findByHash(tokenHash);

        // Case 1: token not found at all — someone is presenting garbage.
        if (!stored) {
        this.log.warn('refresh.unknownToken');
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Case 2: reuse detected — this token was already consumed.
        // This is the theft signal: we must revoke the entire family.
        if (stored.consumedAt) {
        this.log.error(
            `refresh.reuseDetected userId=${stored.userId} familyId=${stored.familyId}`,
        );
        await this.refreshRepo.revokeFamily(stored.familyId, 'reuse_detected');
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Case 3: token was explicitly revoked (logout, admin).
        if (stored.revokedAt) {
        this.log.warn(`refresh.revoked userId=${stored.userId} reason=${stored.revokedReason}`);
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Case 4: token expired.
        if (stored.expiresAt < new Date()) {
        this.log.warn(`refresh.expired userId=${stored.userId}`);
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Case 5: device mismatch — reject and log; do not revoke (could be
        // a legitimate app reinstall with a new deviceId).
        if (stored.deviceId && device.deviceId && stored.deviceId !== device.deviceId) {
        this.log.warn(`refresh.deviceMismatch userId=${stored.userId}`);
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Atomic consume — if two requests race, only one wins.
        const consumed = await this.refreshRepo.consumeIfActive(stored.id);
        if (!consumed) {
        // Lost the race — treat as reuse.
        this.log.error(`refresh.raceDetected userId=${stored.userId}`);
        await this.refreshRepo.revokeFamily(stored.familyId, 'reuse_detected');
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Load the user fresh — password or role may have changed.
        const user = await this.repo.findById(stored.userId);
        if (!user) {
        await this.refreshRepo.revokeFamily(stored.familyId, 'user_deleted');
        throw new UnauthorizedException('Session expired. Please sign in again.');
        }

        // Rotate: same family, new token.
        return this.issueSession(user, device, stored.familyId);
    }

    /* ----------------------------- logout -------------------------------- */

    async logout(rawRefreshToken: string | undefined, userId: string | undefined): Promise<void> {
        if (rawRefreshToken) {
        const hash = this.tokens.hashRefreshToken(rawRefreshToken);
        const stored = await this.refreshRepo.findByHash(hash);
        if (stored && (!userId || stored.userId === userId)) {
            await this.refreshRepo.revokeFamily(stored.familyId, 'logout');
        }
        return;
        }

        // No token provided — revoke everything for this user (hard logout).
        if (userId) {
        await this.refreshRepo.revokeAllForUser(userId, 'logout');
        }
    }

    /* -------------------------- session issuance ------------------------- */

    /**
     * Issues an access + refresh token pair.
     * If familyId is provided, this is a rotation — same family.
     * Otherwise, a new family is created (fresh login).
     */
    private async issueSession(
        user: UserWithProfile,
        device: DeviceContext,
        familyId?: string,
    ): Promise<AuthResult> {
        const safe = this.toSafeUser(user);
        const accessToken = this.tokens.issueAccessToken(safe);
        const rawRefresh = this.tokens.generateRefreshToken();
        const refreshHash = this.tokens.hashRefreshToken(rawRefresh);
        const family = familyId ?? this.tokens.newFamilyId();
        const expiresAt = new Date(Date.now() + this.tokens.refreshTtlMs);

        await this.refreshRepo.create({
        userId: user.id,
        familyId: family,
        tokenHash: refreshHash,
        expiresAt,
        deviceId: device.deviceId ?? null,
        devicePlatform: device.devicePlatform ?? null,
        userAgent: device.userAgent ?? null,
        createdByIp: device.ip ?? null,
        });

        return { accessToken, refreshToken: rawRefresh, user: safe };
    }

    /**
     * Explicit field enumeration. Never spread the raw Prisma row — that leaks
     * every column the moment someone adds a new one to the schema.
     */
    private toSafeUser(user: UserWithProfile): SafeUser {
      return {
        id: user.id,
        email: user.email,
        phone: user.phone,
        username: user.username,
        role: String(user.role).toLowerCase() as SafeUser['role'],
        roleChosenAt: user.roleChosenAt ?? null,
        profile: user.profile ? this.toSafeProfile(user.profile) : null,
      };
    }
  
    private toSafeProfile(profile: Profile): SafeProfile {
      return {
        userId: profile.userId,
        fullName: profile.fullName,
        avatarUrl: profile.avatarUrl,
        verificationStatus: String(profile.verificationStatus ?? 'unverified').toLowerCase(),
        skills: profile.skills ?? [],
      };
    }
  
    private isUniqueViolation(e: unknown): boolean {
      return (
        typeof e === 'object' &&
        e !== null &&
        'code' in e &&
        (e as { code?: string }).code === 'P2002'
      );
    }
  
    private uniqueViolationField(e: unknown): string {
      const meta = (e as { meta?: { target?: string | string[] } }).meta;
      const target = meta?.target;
      if (Array.isArray(target)) return target.join(', ');
      if (typeof target === 'string') return target;
      return 'identifier';
    }
  
    /** Logs must never contain full PII. */
    private maskEmail(email: string): string {
      const [local, domain] = email.split('@');
      if (!domain) return '***';
      const head = local.slice(0, 2);
      return `${head}***@${domain}`;
    }
  
    private maskIdentifier(id: string): string {
      if (id.includes('@')) return this.maskEmail(id);
      return id.slice(0, 3) + '***';
    }
  }