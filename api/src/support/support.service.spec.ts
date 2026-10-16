import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { Role, SupportTicketStatus } from '@prisma/client';
import { SupportService } from './support.service';

describe('SupportService', () => {
  const prisma: any = {
    supportTicket: { findMany: jest.fn(), create: jest.fn(), findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    supportTicketMessage: { create: jest.fn() },
    $transaction: jest.fn(),
  };
  let service: SupportService;
  beforeEach(() => { jest.clearAllMocks(); service = new SupportService(prisma); });

  it('restricts ticket detail to the requester or an admin', async () => {
    prisma.user.findUnique.mockImplementation(({ where }: any) => Promise.resolve({ role: where.id === 'admin-user' ? Role.ADMIN : Role.CLIENT }));
    prisma.supportTicket.findUnique.mockResolvedValue({ id: 't1', requesterId: 'owner', messages: [] });
    await expect(service.get('other-user', 't1')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.get('admin-user', 't1')).resolves.toMatchObject({ id: 't1' });
  });

  it('rejects replies to closed tickets', async () => {
    prisma.user.findUnique.mockResolvedValue({ role: Role.CLIENT });
    prisma.supportTicket.findUnique.mockResolvedValue({ id: 't1', requesterId: 'owner', status: SupportTicketStatus.CLOSED });
    await expect(service.reply('owner', 't1', 'Please help')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
