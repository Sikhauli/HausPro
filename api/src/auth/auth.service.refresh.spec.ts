// src/auth/auth.service.refresh.spec.ts
import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';

import { AuthService } from './auth.service';
import { DeliveryService } from '../delivery/delivery.service';
import { AuthRepository } from './auth.repository';
import { RefreshTokenRepository } from './tokens/refresh-token.repository';
import { TokenService } from './tokens/token.service';

describe('AuthService.refresh', () => {
  let svc: AuthService;
  let repo: jest.Mocked<AuthRepository>;
  let refreshRepo: jest.Mocked<RefreshTokenRepository>;
  let tokens: jest.Mocked<TokenService>;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DeliveryService, useValue: { generateOtp: jest.fn().mockReturnValue('123456'), sendEmail: jest.fn().mockResolvedValue({ delivered: true }) } },
        {
          provide: AuthRepository,
          useValue: {
            createUser: jest.fn(),
            findByIdentifier: jest.fn(),
            findById: jest.fn(),
          },
        },
        {
          provide: RefreshTokenRepository,
          useValue: {
            create: jest.fn(),
            findByHash: jest.fn(),
            consumeIfActive: jest.fn(),
            revokeFamily: jest.fn(),
            revokeAllForUser: jest.fn(),
            deleteExpired: jest.fn(),
          },
        },
        {
          provide: TokenService,
          useValue: {
            issueAccessToken: jest.fn().mockReturnValue('access-token'),
            generateRefreshToken: jest.fn().mockReturnValue('raw-refresh'),
            hashRefreshToken: jest.fn().mockImplementation((t: string) => `hash(${t})`),
            newFamilyId: jest.fn().mockReturnValue('fam-new'),
            safeEqual: jest.fn(),
            refreshTtlMs: 30 * 24 * 60 * 60 * 1000,
          },
        },
      ],
    }).compile();

    svc = mod.get(AuthService);
    repo = mod.get(AuthRepository);
    refreshRepo = mod.get(RefreshTokenRepository);
    tokens = mod.get(TokenService);
  });

  it('rejects reuse of a consumed token and revokes the whole family', async () => {
    const family = 'fam-1';
    refreshRepo.findByHash.mockResolvedValue({
      id: 'rt-1',
      userId: 'u1',
      familyId: family,
      tokenHash: 'hash(raw-token)',
      consumedAt: new Date(),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 1e9),
      deviceId: null,
      devicePlatform: null,
      userAgent: null,
      createdByIp: null,
      revokedReason: null,
      createdAt: new Date(),
    } as any);

    await expect(svc.refresh('raw-token')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshRepo.revokeFamily).toHaveBeenCalledWith(family, 'reuse_detected');
  });

  it('loses the consume race gracefully and treats it as reuse', async () => {
    refreshRepo.findByHash.mockResolvedValue({
      id: 'rt-1',
      userId: 'u1',
      familyId: 'fam-1',
      tokenHash: 'hash(raw)',
      consumedAt: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 1e9),
      deviceId: null,
      devicePlatform: null,
      userAgent: null,
      createdByIp: null,
      revokedReason: null,
      createdAt: new Date(),
    } as any);
    refreshRepo.consumeIfActive.mockResolvedValue(null);
    refreshRepo.revokeFamily.mockResolvedValue(1);

    await expect(svc.refresh('raw')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshRepo.revokeFamily).toHaveBeenCalledWith('fam-1', 'reuse_detected');
  });

  it('rotates successfully: old consumed, new issued, same family', async () => {
    refreshRepo.findByHash.mockResolvedValue({
      id: 'rt-1',
      userId: 'u1',
      familyId: 'fam-1',
      tokenHash: 'hash(raw)',
      consumedAt: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 1e9),
      deviceId: null,
      devicePlatform: null,
      userAgent: null,
      createdByIp: null,
      revokedReason: null,
      createdAt: new Date(),
    } as any);
    refreshRepo.consumeIfActive.mockResolvedValue({ id: 'rt-1' } as any);
    repo.findById.mockResolvedValue({
      id: 'u1',
      email: 'a@b.com',
      phone: null,
      username: null,
      role: 'CLIENT',
      passwordHash: 'x',
      profile: null,
    } as any);

    const result = await svc.refresh('raw');
    expect(result.refreshToken).toBeDefined();
    expect(refreshRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: 'fam-1' }),
    );
  });

  it('revokes the refresh-token family on logout', async () => {
    refreshRepo.findByHash.mockResolvedValue({
      id: 'rt-logout', userId: 'u1', familyId: 'fam-logout',
      tokenHash: 'hash(raw-token)', consumedAt: null, revokedAt: null,
      expiresAt: new Date(Date.now() + 1e9),
    } as any);
    await svc.logout('raw-token', undefined);
    expect(refreshRepo.findByHash).toHaveBeenCalledWith('hash(raw-token)');
    expect(refreshRepo.revokeFamily).toHaveBeenCalledWith('fam-logout', 'logout');
  });

  it('revokes every refresh-token family on hard logout', async () => {
    refreshRepo.revokeAllForUser.mockResolvedValue(3);
    await svc.logout(undefined, 'u1');
    expect(refreshRepo.revokeAllForUser).toHaveBeenCalledWith('u1', 'logout');
  });

});
