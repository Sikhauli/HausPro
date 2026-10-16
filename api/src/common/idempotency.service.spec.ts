import { ConflictException } from '@nestjs/common';
import { IdempotencyService } from './idempotency.service';

describe('IdempotencyService', () => {
  const prisma: any = {
    idempotencyKey: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };
  let service: IdempotencyService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.idempotencyKey.deleteMany.mockResolvedValue({ count: 0 });
    service = new IdempotencyService(prisma);
  });

  it('claims a new key before allowing the operation to run', async () => {
    prisma.idempotencyKey.create.mockResolvedValue({ id: 'idem-1' });
    await expect(service.begin('request-123', 'user-1', 'POST /jobs', { title: 'Repair' })).resolves.toBeNull();
    expect(prisma.idempotencyKey.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ key: 'request-123', userId: 'user-1', route: 'POST /jobs' }),
    });
  });

  it('returns the stored response for an identical completed request', async () => {
    prisma.idempotencyKey.create.mockRejectedValue({ code: 'P2002' });
    prisma.idempotencyKey.findUnique.mockResolvedValue({ requestHash: service.hash({ title: 'Repair' }), responseJson: { id: 'job-1' } });
    await expect(service.begin('request-123', 'user-1', 'POST /jobs', { title: 'Repair' })).resolves.toMatchObject({ responseJson: { id: 'job-1' } });
  });

  it('rejects reuse of a key with a different request body', async () => {
    prisma.idempotencyKey.create.mockRejectedValue({ code: 'P2002' });
    prisma.idempotencyKey.findUnique.mockResolvedValue({ requestHash: service.hash({ title: 'Different' }), responseJson: { id: 'job-1' } });
    await expect(service.begin('request-123', 'user-1', 'POST /jobs', { title: 'Repair' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a concurrent duplicate while the original request is pending', async () => {
    prisma.idempotencyKey.create.mockRejectedValue({ code: 'P2002' });
    prisma.idempotencyKey.findUnique.mockResolvedValue({ requestHash: service.hash({ title: 'Repair' }), responseJson: null });
    await expect(service.begin('request-123', 'user-1', 'POST /jobs', { title: 'Repair' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects malformed idempotency keys', async () => {
    await expect(service.begin('bad key with spaces', 'user-1', 'POST /jobs', {})).rejects.toThrow();
    expect(prisma.idempotencyKey.create).not.toHaveBeenCalled();
  });
});
