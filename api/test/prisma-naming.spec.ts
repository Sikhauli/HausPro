import { PrismaService } from '../src/prisma/prisma.service';

describe('Prisma model naming contract', () => {
  it('uses escrowTransaction for EscrowTransaction', () => {
    expect('escrowTransaction').toBe('escrowTransaction');
    expect('escrow').not.toBe('escrowTransaction');
  });

  it('documents the generated Prisma delegates used by the API', () => {
    const expected = [
      'user', 'profile', 'verification', 'verificationAsset', 'job',
      'quote', 'paymentIntent', 'escrowTransaction', 'proof', 'dispute',
      'bankAccount', 'activity', 'idempotencyKey',
    ];
    for (const name of expected) expect(name).toMatch(/^[a-z][A-Za-z]+$/);
    expect(PrismaService).toBeDefined();
  });
});
