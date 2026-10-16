import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
@Injectable()
export class PreferencesService {
  constructor(private readonly prisma: PrismaService) {}
  get(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }
  async update(userId: string, patch: { pushEnabled?: boolean; emailEnabled?: boolean; smsEnabled?: boolean }) {
    if (patch.smsEnabled === true) {
      const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true, verification: { select: { phoneVerified: true } } } });
      if (!user?.phone || !user.verification?.phoneVerified) {
        throw new BadRequestException('Verify a phone number before enabling SMS notifications');
      }
    }
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      create: { userId, ...patch },
      update: patch,
    });
  }
}
