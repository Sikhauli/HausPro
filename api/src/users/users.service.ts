import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
  } from '@nestjs/common';
  import { Prisma, Role } from '@prisma/client';
  import { PrismaService } from '../prisma/prisma.service';
  
  @Injectable()
  export class UsersService {
    constructor(private readonly prisma: PrismaService) {}
  
    /**
     * Allows a user to choose their own non-privileged role.
     *
     * Allowed:
     * - CLIENT
     * - PRO
     *
     * ADMIN is intentionally excluded.
     */
    async setMyRole(userId: string, roleInput: string) {
      const desired = this.parseRole(roleInput);
    
      if (desired === Role.ADMIN) {
        throw new ForbiddenException('You cannot assign yourself the ADMIN role');
      }
    
      const current = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, roleChosenAt: true },
      });
      if (!current) throw new NotFoundException('User not found');
    
      // Once explicitly selected, the same role is idempotent and a different role is rejected.
      if (current.roleChosenAt) {
        if (current.role !== desired) {
          throw new BadRequestException('Your role has already been set and cannot be changed from here.');
        }
        return this.updateUserRole(userId, desired);
      }

      // Atomically claim the first choice so concurrent requests cannot switch the role.
      const claimed = await this.prisma.user.updateMany({
        where: { id: userId, roleChosenAt: null },
        data: { role: desired, roleChosenAt: new Date() },
      });
      if (claimed.count !== 1) {
        const latest = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true, roleChosenAt: true } });
        if (!latest) throw new NotFoundException('User not found');
        if (latest.roleChosenAt && latest.role === desired) return this.updateUserRole(userId, desired);
        throw new BadRequestException('Your role has already been set and cannot be changed from here.');
      }
      return this.updateUserRole(userId, desired);
    }
    
    /**
     * Allows an ADMIN to assign any role.
     *
     * This method should only be reachable from an ADMIN-protected endpoint.
     */
    async setUserRole(
      actorUserId: string,
      targetUserId: string,
      roleInput: string,
    ) {
      // Verify the caller is actually an ADMIN.
      const actor = await this.prisma.user.findUnique({
        where: { id: actorUserId },
        select: { id: true, role: true },
      });
  
      if (!actor) {
        throw new NotFoundException('Authenticated user not found');
      }
  
      if (actor.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Only administrators can assign user roles',
        );
      }
  
      const role = this.parseRole(roleInput);
  
      return this.updateUserRole(targetUserId, role, true);
    }
  
    /**
     * Get a user's profile.
     */
    async profile(userId: string) {
      const profile = await this.prisma.profile.findUnique({
        where: {
          userId,
        },
      });
  
      if (!profile) {
        throw new NotFoundException('Profile not found');
      }
  
      return profile;
    }
  
    async updateProfile(userId: string, patch: { fullName?: string; skills?: string[] }) {
      const data: Prisma.ProfileUpdateInput = {};
      if (patch.fullName !== undefined) {
        const fullName = patch.fullName.trim();
        if (fullName.length < 2) throw new BadRequestException('Full name must be at least 2 characters');
        data.fullName = fullName;
      }
      if (patch.skills !== undefined) {
        const skills = patch.skills.map(skill => String(skill).trim()).filter(Boolean);
        if (skills.some(skill => skill.length > 60)) throw new BadRequestException('Each skill must be 60 characters or fewer');
        data.skills = Array.from(new Set(skills)).slice(0, 20);
      }
      const exists = await this.prisma.profile.findUnique({ where: { userId }, select: { userId: true } });
      if (!exists) throw new NotFoundException('Profile not found');
      return this.prisma.profile.update({ where: { userId }, data });
    }

    /**
     * Safely convert external input into a Prisma Role.
     *
     * Do not use:
     *
     *   roleInput as Role
     *
     * because TypeScript casting does NOT validate runtime input.
     */
    private parseRole(roleInput: string): Role {
      if (typeof roleInput !== 'string') {
        throw new BadRequestException('Role must be a string');
      }
  
      const normalized = roleInput.trim().toUpperCase();
  
      switch (normalized) {
        case Role.CLIENT:
          return Role.CLIENT;
  
        case Role.PRO:
          return Role.PRO;
  
        case Role.ADMIN:
          return Role.ADMIN;
  
        default:
          throw new BadRequestException(
            `Unsupported role: ${roleInput}`,
          );
      }
    }
  
    /**
     * Centralized role update.
     */
    private async updateUserRole(userId: string, role: Role, markChosen = false) {
      try {
        const user = await this.prisma.user.update({
          where: {
            id: userId,
          },
          data: {
            role,
            ...(markChosen ? { roleChosenAt: new Date() } : {}),
          },
          include: {
            profile: true,
          },
        });
  
        return {
          id: user.id,
          role: user.role,
          profile: user.profile,
        };
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        ) {
          throw new NotFoundException('User not found');
        }
  
        throw error;
      }
    }
  }
  