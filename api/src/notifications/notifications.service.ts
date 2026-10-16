import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from '../delivery/delivery.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly delivery: DeliveryService) {}
  async list(userId: string, cursor?: string) {
    const cursorRow = cursor ? await this.prisma.notification.findFirst({ where: { id: cursor, userId }, select: { id: true, createdAt: true } }) : null;
    if (cursor && !cursorRow) throw new NotFoundException('Notification cursor not found');
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId, ...(cursorRow ? { OR: [{ createdAt: { lt: cursorRow.createdAt } }, { createdAt: cursorRow.createdAt, id: { lt: cursorRow.id } }] } : {}) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 51,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    const hasMore = rows.length > 50;
    const items = hasMore ? rows.slice(0, 50) : rows;
    return { items, unreadCount, nextCursor: hasMore ? items[items.length - 1].id : null };
  }
  async read(userId:string,id:string){const n=await this.prisma.notification.findFirst({where:{id,userId}});if(!n)throw new NotFoundException('Notification not found');return this.prisma.notification.update({where:{id},data:{readAt:new Date()}})}
  async readAll(userId:string){return this.prisma.notification.updateMany({where:{userId,readAt:null},data:{readAt:new Date()}})}
  async registerDevice(userId: string, token: string, platform: string) { return this.delivery.registerPushToken(userId, token, platform); }
  async removeCurrentDevice(userId: string, token: string) { const device = await this.prisma.pushDeviceToken.findFirst({ where: { token, userId } }); if (!device) return { removed: true }; await this.prisma.pushDeviceToken.delete({ where: { id: device.id } }); return { removed: true }; }
  async removeDevice(userId: string, id: string) { const device = await this.prisma.pushDeviceToken.findFirst({ where: { id, userId } }); if (!device) throw new NotFoundException('Device token not found'); await this.prisma.pushDeviceToken.delete({ where: { id } }); return { removed: true }; }
  async remove(userId:string,id:string){const n=await this.prisma.notification.findFirst({where:{id,userId}});if(!n)throw new NotFoundException('Notification not found');return this.prisma.notification.delete({where:{id}})}
}
