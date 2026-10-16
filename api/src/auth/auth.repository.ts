import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma, User, Profile } from '@prisma/client';

type UserWithProfile = User & { profile: Profile | null };

@Injectable()
export class AuthRepository {
  constructor(public readonly prisma: PrismaService) {}

  /**
   * Create a user + profile in a single transaction.
   * Throws Prisma P2002 on unique-constraint violation.
   */
  async createUser(data: {
    email: string;
    phone?: string | null;
    username?: string | null;
    passwordHash: string;
    fullName?: string | null;
  }): Promise<UserWithProfile> {
    return this.prisma.user.create({
      data: {
        email: data.email,
        phone: data.phone ?? null,
        username: data.username ?? null,
        passwordHash: data.passwordHash,
        profile: {
          create: { fullName: data.fullName ?? null },
        },
      },
      include: { profile: true },
    });
  }

  async findByIdentifier(identifier: string): Promise<UserWithProfile | null> {
    return this.prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier },
          { phone: identifier },
          { username: identifier },
        ],
      },
      include: { profile: true },
    });
  }

  async findById(id: string): Promise<UserWithProfile | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: { profile: true },
    });
  }
}