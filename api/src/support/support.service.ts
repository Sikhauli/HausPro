import { ForbiddenException, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Role, SupportTicketStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  private async currentRole(userId: string): Promise<Role> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) throw new ForbiddenException('Authenticated user no longer exists');
    return user.role;
  }

  async list(userId: string) {
    const role = await this.currentRole(userId);
    return this.prisma.supportTicket.findMany({
      where: role === Role.ADMIN ? {} : { requesterId: userId },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: { _count: { select: { messages: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });
  }

  async create(userId: string, dto: { subject: string; category: string; message: string; priority?: 'LOW'|'NORMAL'|'HIGH' }) {
    const subject = dto.subject.trim(); const message = dto.message.trim();
    if (subject.length < 5 || message.length < 10) throw new BadRequestException('Subject or message is too short after trimming whitespace');
    const since = new Date(Date.now() - 24 * 60 * 60_000);
    const recentCount = await this.prisma.supportTicket.count({ where: { requesterId: userId, createdAt: { gte: since } } });
    if (recentCount >= 5) throw new BadRequestException('Daily support-ticket limit reached. Reply to an existing ticket or try again tomorrow.');
    const priority = dto.category === 'SAFETY' || dto.category === 'PAYMENT' ? 'HIGH' : dto.category === 'ACCOUNT' || dto.category === 'VERIFICATION' ? 'NORMAL' : 'LOW';
    return this.prisma.supportTicket.create({
      data: {
        requesterId: userId,
        subject,
        category: dto.category,
        priority,
        messages: { create: { authorId: userId, body: message } },
      },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  async get(userId: string, id: string) {
    const role = await this.currentRole(userId);
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id },
      include: { messages: { where: role === Role.ADMIN ? {} : { internal: false }, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, role: true, profile: { select: { fullName: true } } } } } } },
    });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    if (ticket.requesterId !== userId && role !== Role.ADMIN) throw new ForbiddenException('You cannot access this support ticket');
    return ticket;
  }

  async reply(userId: string, id: string, body: string) {
    const role = await this.currentRole(userId);
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    if (ticket.requesterId !== userId && role !== Role.ADMIN) throw new ForbiddenException('You cannot reply to this support ticket');
    if (
      ([SupportTicketStatus.CLOSED, SupportTicketStatus.RESOLVED] as SupportTicketStatus[]).includes(
        ticket.status,
      )
    ) {
      throw new BadRequestException('This ticket is closed. Create a new ticket if you need more help.');
    }
    if (body.trim().length === 0) throw new BadRequestException('Reply cannot be empty');
    return this.prisma.$transaction(async tx => {
      const message = await tx.supportTicketMessage.create({ data: { ticketId: id, authorId: userId, body: body.trim() } });
      await tx.supportTicket.update({ where: { id }, data: { status: role === Role.ADMIN ? SupportTicketStatus.WAITING_ON_USER : SupportTicketStatus.OPEN } });
      return message;
    });
  }
}
