// auth.service.spec.ts
import { Test } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { DeliveryService } from '../delivery/delivery.service';
import { AuthRepository } from './auth.repository';
import { TokenService } from './tokens/token.service';
import { RefreshTokenRepository } from './tokens/refresh-token.repository';
import * as bcrypt from 'bcryptjs';

describe('AuthService', () => {
  let svc: AuthService;
  let repo: jest.Mocked<AuthRepository>;
  let tokens: jest.Mocked<TokenService>;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DeliveryService, useValue: { generateOtp: jest.fn().mockReturnValue('123456'), sendEmail: jest.fn().mockResolvedValue({ delivered: true }) } },
        { provide: AuthRepository, useValue: { createUser: jest.fn(), findByIdentifier: jest.fn(), findById: jest.fn() } },
        { provide: RefreshTokenRepository, useValue: { create: jest.fn().mockResolvedValue({ id: 'rt-1' }), findByHash: jest.fn(), consumeIfActive: jest.fn(), revokeFamily: jest.fn(), revokeAllForUser: jest.fn(), deleteExpired: jest.fn() } },
        { provide: TokenService, useValue: { issueAccessToken: jest.fn().mockReturnValue('tok'), generateRefreshToken: jest.fn().mockReturnValue('refresh-token'), hashRefreshToken: jest.fn().mockImplementation((token: string) => `hash(${token})`), newFamilyId: jest.fn().mockReturnValue('fam-1'), refreshTtlMs: 30 * 24 * 60 * 60 * 1000 } },
      ],
    }).compile();
    svc = mod.get(AuthService);
    repo = mod.get(AuthRepository);
    tokens = mod.get(TokenService);
  });

  describe('register', () => {
    it('translates Prisma P2002 into a 409 ConflictException', async () => {
      const err: any = new Error('unique');
      err.code = 'P2002';
      err.meta = { target: ['email'] };
      repo.createUser.mockRejectedValue(err);

      await expect(
        svc.register({ email: 'a@b.com', password: 'Password1' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('does NOT leak the password hash in the response', async () => {
      repo.createUser.mockResolvedValue({
        id: 'u1', email: 'a@b.com', phone: null, username: null,
        passwordHash: 'secret-hash', role: 'CLIENT',
        profile: { id: 'p1', fullName: 'A', avatarUrl: null, verificationStatus: 'UNVERIFIED' },
      } as any);

      const result = await svc.register({ email: 'a@b.com', password: 'Password1' } as any);
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(result.user)).not.toContain('secret-hash');
    });
  });

  describe('login', () => {
    it('runs bcrypt even when the user does not exist (timing defense)', async () => {
      repo.findByIdentifier.mockResolvedValue(null);
      const spy = jest.spyOn(bcrypt, 'compare');

      await expect(svc.login('ghost@b.com', 'anything')).rejects.toBeInstanceOf(UnauthorizedException);
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('returns the same error message for unknown-user and wrong-password', async () => {
      repo.findByIdentifier.mockResolvedValueOnce(null);
      const errA = await svc.login('ghost@b.com', 'x').catch((e) => e);

      const hash = await bcrypt.hash('correct-password', 12);
      repo.findByIdentifier.mockResolvedValueOnce({
        id: 'u1', passwordHash: hash, email: 'a@b.com', profile: null,
      } as any);
      const errB = await svc.login('a@b.com', 'wrong-password').catch((e) => e);

      expect(errA.message).toBe(errB.message);
    });
  });
});