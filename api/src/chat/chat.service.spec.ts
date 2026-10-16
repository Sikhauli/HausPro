import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ChatService } from './chat.service';
import { PrismaService } from '../prisma/prisma.service';
import { DeliveryService } from '../delivery/delivery.service';
import { JobStatus, QuoteStatus, Role } from '@prisma/client';

describe('ChatService job-scoped messaging rules', () => {
  let service: ChatService;
  let prisma: any;
  let delivery: any;

  beforeEach(() => {
    prisma = {
      job: { findUnique: jest.fn() },
      user: { findMany: jest.fn() },
      chat: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
      chatParticipant: { findUnique: jest.fn(), findMany: jest.fn() },
      message: { findMany: jest.fn(), count: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
      $transaction: jest.fn(async (fn) => fn(prisma)),
    };
    delivery = { enqueueNotification: jest.fn() };
    service = new ChatService(prisma as PrismaService, delivery as DeliveryService);
  });

  it('rejects chats when the participant only submitted a quote', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1', clientId: 'client-1', status: JobStatus.ACCEPTED,
      quotes: [{ proId: 'pro-1', status: QuoteStatus.SUBMITTED }], disputes: [],
    });
    await expect(service.create('client-1', 'pro-1', 'job-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.chat.create).not.toHaveBeenCalled();
  });

  it('creates a conversation only for the accepted client/pro pair', async () => {
    prisma.job.findUnique.mockResolvedValue({
      id: 'job-1', clientId: 'client-1', status: JobStatus.ACCEPTED,
      quotes: [{ proId: 'pro-1', status: QuoteStatus.ACCEPTED }], disputes: [],
    });
    prisma.user.findMany.mockResolvedValue([{ id: 'client-1', role: Role.CLIENT }, { id: 'pro-1', role: Role.PRO }]);
    prisma.chat.findFirst.mockResolvedValue(null);
    prisma.chat.create.mockResolvedValue({ id: 'chat-1', jobId: 'job-1' });
    await expect(service.create('client-1', 'pro-1', 'job-1')).resolves.toMatchObject({ id: 'chat-1' });
    expect(prisma.chat.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ jobId: 'job-1' }) }));
  });

  it('blocks message sends while the job is disputed', async () => {
    prisma.chatParticipant.findUnique.mockResolvedValue({
      chatId: 'chat-1', userId: 'client-1',
      chat: { id: 'chat-1', job: { status: JobStatus.DISPUTED, disputes: [{ id: 'dispute-1' }] } },
    });
    await expect(service.send('client-1', 'chat-1', 'Hello')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects messages after the job is completed', async () => {
    prisma.chatParticipant.findUnique.mockResolvedValue({
      chatId: 'chat-1', userId: 'client-1',
      chat: { id: 'chat-1', job: { status: JobStatus.COMPLETED, disputes: [] } },
    });
    await expect(service.send('client-1', 'chat-1', 'Hello')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
