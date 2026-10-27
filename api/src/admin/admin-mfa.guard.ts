import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const SKIP_ADMIN_MFA = 'skipAdminMfa';
export const SkipAdminMfa = () => SetMetadata(SKIP_ADMIN_MFA, true);

@Injectable()
export class AdminMfaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(SKIP_ADMIN_MFA, [context.getHandler(), context.getClass()])) return true;
    if (this.config.get<string>('ADMIN_MFA_REQUIRED', 'false') !== 'true') return true;

    const request = context.switchToHttp().getRequest<{ user?: { sub?: string }; headers: Record<string, string | string[] | undefined> }>();
    const adminId = request.user?.sub;
    if (!adminId) throw new ForbiddenException('Administrator authentication is required');
    const user = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { role: true, adminMfaEnabledAt: true },
    });
    if (user?.role !== Role.ADMIN) throw new ForbiddenException('Administrator access required');
    if (!user.adminMfaEnabledAt) throw new ForbiddenException('Administrator MFA enrollment is required');

    const header = request.headers['x-admin-mfa-token'];
    if (typeof header !== 'string' || !header) throw new ForbiddenException('Verify administrator MFA and send X-Admin-MFA-Token');
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; scope: string }>(header, {
        issuer: 'haus-pro',
        audience: 'haus-admin',
      });
      if (payload.sub !== adminId || payload.scope !== 'admin:mfa') throw new Error('wrong scope');
    } catch {
      throw new ForbiddenException('Administrator MFA verification expired or is invalid');
    }
    return true;
  }
}
