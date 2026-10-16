import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { JobStatus, Prisma, QuoteStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from '../delivery/delivery.service';

const ACTIVE_DISPUTE_STATUSES = ['OPEN', 'UNDER_REVIEW'] as const;
const CLOSED_JOB_STATUSES = [JobStatus.COMPLETED, JobStatus.CANCELLED] as const;
const CHAT_ALLOWED: JobStatus[] = [ JobStatus.ACCEPTED, JobStatus.IN_PROGRESS, JobStatus.AWAITING_CONFIRMATION ];

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService, private readonly delivery: DeliveryService) {}

  async list(userId: string) {
    const chats = await this.prisma.chat.findMany({
      where: { participants: { some: { userId } }, job: { status: { notIn: [...CLOSED_JOB_STATUSES] } } },
      include: {
        job: { select: { id: true, title: true, status: true, disputes: { where: { status: { in: [...ACTIVE_DISPUTE_STATUSES] } }, select: { id: true }, take: 1 } } },
        participants: { include: { user: { select: { id: true, username: true, role: true, profile: { select: { fullName: true, avatarUrl: true } } } } } },
        messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
      orderBy: { updatedAt: 'desc' }, take: 100,
    });
    const chatIds = chats.filter((chat) => chat.job).map((chat) => chat.id);
    const unreadGroups = chatIds.length ? await this.prisma.message.groupBy({
      by: ['chatId'], where: { chatId: { in: chatIds }, senderId: { not: userId }, readAt: null }, _count: { _all: true },
    }) : [];
    const unreadByChat = new Map(unreadGroups.map((group) => [group.chatId, group._count._all]));
    return chats.filter((chat) => chat.job).map((chat) => {
      const counterpart = chat.participants.find((p) => p.userId !== userId)?.user;
      const unreadCount = unreadByChat.get(chat.id) || 0;
      const disputeOpen = chat.job!.status === JobStatus.DISPUTED || chat.job!.disputes.length > 0;
      return {
        ...chat,
        counterpart: counterpart ? { id: counterpart.id, name: counterpart.profile?.fullName || counterpart.username || (counterpart.role === Role.PRO ? 'Professional' : 'Client'), role: counterpart.role, avatarUrl: counterpart.profile?.avatarUrl || null } : null,
        unreadCount,
        canSend: !disputeOpen,
        closedReason: disputeOpen ? 'DISPUTE' : null,
      };
    });
  }

  async create(userId: string, participantId: string, jobId?: string) {
    if (!participantId || participantId === userId || !jobId) throw new BadRequestException('A different participant and a related job are required to create a chat');
    const job = await this.prisma.job.findUnique({ where: { id: jobId }, include: { quotes: { select: { proId: true, status: true } }, disputes: { where: { status: { in: [...ACTIVE_DISPUTE_STATUSES] } }, select: { id: true }, take: 1 } } });
    if (!job) throw new NotFoundException('Job not found');
    if (job.status === JobStatus.DISPUTED || job.disputes.length) throw new ConflictException('Chat creation is disabled while this job is disputed');
    if (CLOSED_JOB_STATUSES.includes(job.status as typeof CLOSED_JOB_STATUSES[number])) throw new ConflictException('Chat is closed because this job is complete or cancelled');
    if (!CHAT_ALLOWED.includes(job.status))  throw new ConflictException('Chat is available only after a quote has been accepted');
   
    const acceptedQuote = job.quotes.find((q) => q.status === QuoteStatus.ACCEPTED);
    const isValidPair = !!acceptedQuote && ((userId === job.clientId && participantId === acceptedQuote.proId) || (participantId === job.clientId && userId === acceptedQuote.proId));
    if (!isValidPair) throw new ForbiddenException('Only the client and professional assigned to this job can chat');

    const users = await this.prisma.user.findMany({ where: { id: { in: [userId, participantId] } }, select: { id: true, role: true } });
    if (users.length !== 2) throw new NotFoundException('Chat participant not found');
    const client = users.find((u) => u.id === job.clientId);
    const pro = users.find((u) => u.id === acceptedQuote!.proId);
    if (!client || client.role !== Role.CLIENT || !pro || pro.role !== Role.PRO) throw new ForbiddenException('Chat requires one client and the assigned professional');

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.chat.findFirst({
        where: { jobId, AND: [ { participants: { some: { userId } } }, { participants: { some: { userId: participantId } } } ] },
        include: { participants: true },
      });
      if (existing && existing.participants.length === 2) return existing;
      return tx.chat.create({ data: { jobId, participants: { create: [{ userId }, { userId: participantId }] } }, include: { participants: true } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async get(userId: string, chatId: string) {
    const chat = await this.assertParticipant(userId, chatId);
    const counterpart = chat.participants.find((p) => p.userId !== userId)?.user;
    const disputeOpen = chat.job?.status === JobStatus.DISPUTED || !!chat.job?.disputes.length;
    return {
      id: chat.id, jobId: chat.jobId, updatedAt: chat.updatedAt,
      job: chat.job ? { id: chat.job.id, title: chat.job.title, status: chat.job.status } : null,
      counterpart: counterpart ? { id: counterpart.id, name: counterpart.profile?.fullName || counterpart.username || (counterpart.role === Role.PRO ? 'Professional' : 'Client'), role: counterpart.role, avatarUrl: counterpart.profile?.avatarUrl || null } : null,
      canSend: !disputeOpen,
      closedReason: disputeOpen ? 'DISPUTE' : null,
    };
  }

  async messages(userId: string, chatId: string, before?: string) {
    const chat = await this.assertParticipant(userId, chatId);
    const cursor = before ? await this.prisma.message.findFirst({ where: { id: before, chatId }, select: { id: true, createdAt: true } }) : null;
    if (before && !cursor) throw new BadRequestException('Message cursor does not belong to this chat');
    const rows = await this.prisma.message.findMany({ where: { chatId, ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50, include: { sender: { select: { id: true, username: true } } } });
    const items = rows.reverse();
    const job = chat.job;
    const canSend = !!job && !CLOSED_JOB_STATUSES.includes(job.status as typeof CLOSED_JOB_STATUSES[number]) && job.status !== JobStatus.DISPUTED && !job.disputes.length;
    return {
      items,
      nextCursor: rows.length === 50 ? rows[rows.length - 1].id : null,
      canSend,
      closedReason: canSend ? null : job?.status === JobStatus.DISPUTED || job?.disputes.length ? 'DISPUTE' : 'JOB_CLOSED',
    };
  }

  async send(userId: string, chatId: string, body: string) {
    const chat = await this.assertParticipant(userId, chatId);
    this.assertChatWritable(chat);
    const normalized = body.trim(); if (!normalized) throw new BadRequestException('Message cannot be empty');
    if (normalized.length > 4000) throw new BadRequestException('Message is too long');
    return this.prisma.$transaction(async (tx) => {
      // Recheck state inside the transaction to reduce the dispute/send race window.
      const current = await tx.chat.findUnique({
        where: { id: chatId },
        include: {
          job: {
            include: {
              disputes: {
                where: { status: { in: [...ACTIVE_DISPUTE_STATUSES] } },
                select: { id: true }, take: 1,
              },
            },
          },
        },
      });
      if (!current || !current.job) throw new NotFoundException('Chat is no longer available');
      this.assertChatWritable(current);
      const message = await tx.message.create({ data: { chatId, senderId: userId, body: normalized } });
      await tx.chat.update({ where: { id: chatId }, data: { updatedAt: new Date() } });
      const otherParticipants = await tx.chatParticipant.findMany({ where: { chatId, userId: { not: userId } }, select: { userId: true } });
      for (const participant of otherParticipants) await this.delivery.enqueueNotification(tx, participant.userId, 'CHAT_MESSAGE', 'New message', normalized.slice(0, 180), { chatId, messageId: message.id });
      const jobId = current.job.id;
      await tx.auditEvent.createMany({ data: [
        { userId, action: 'CHAT_MESSAGE_SENT', resourceType: 'Chat', resourceId: chatId, metadata: { chatId, jobId, messageId: message.id } },
        ...otherParticipants.map((participant) => ({ userId: participant.userId, action: 'CHAT_MESSAGE_RECEIVED', resourceType: 'Chat', resourceId: chatId, metadata: { chatId, jobId, messageId: message.id } })),
      ] });
      return message;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async read(userId: string, chatId: string) { await this.assertParticipant(userId, chatId); return this.prisma.message.updateMany({ where: { chatId, senderId: { not: userId }, readAt: null }, data: { readAt: new Date() } }); }

  private async assertParticipant(userId: string, chatId: string) {
    const p = await this.prisma.chatParticipant.findUnique({
      where: { chatId_userId: { chatId, userId } },
      include: {
        chat: {
          include: {
            participants: { include: { user: { select: { id: true, username: true, role: true, profile: { select: { fullName: true, avatarUrl: true } } } } } },
            job: {
              include: {
                disputes: {
                  where: { status: { in: [...ACTIVE_DISPUTE_STATUSES] } },
                  select: { id: true }, take: 1,
                },
              },
            },
          },
        },
      },
    });
    if (!p) throw new ForbiddenException('You are not a participant in this chat');
    if (!p.chat.job) throw new ConflictException('Chat is no longer attached to an active job');
    if (CLOSED_JOB_STATUSES.includes(p.chat.job.status as typeof CLOSED_JOB_STATUSES[number])) throw new ConflictException('Chat is closed because the job is complete or cancelled');
    return p.chat;
  }

  private assertChatWritable(chat: { job: { status: JobStatus; disputes: Array<{ id: string }> } | null }) {
    if (!chat.job) throw new ConflictException('Chat is no longer attached to an active job');
    if (chat.job.status === JobStatus.DISPUTED || chat.job.disputes.length) throw new ConflictException('Messaging is paused while this job is under dispute');
    if (CLOSED_JOB_STATUSES.includes(chat.job.status as typeof CLOSED_JOB_STATUSES[number])) throw new ConflictException('Chat is closed because the job is complete or cancelled');
  }
}
