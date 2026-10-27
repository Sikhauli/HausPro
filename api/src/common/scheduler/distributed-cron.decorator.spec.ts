import { DistributedCron } from './distributed-cron.decorator';

describe('DistributedCron', () => {
  function decorate(target: any, method: string, lockName: string) {
    const descriptor = Object.getOwnPropertyDescriptor(target.prototype, method)!;
    DistributedCron('*/5 * * * *', lockName)(target.prototype, method, descriptor);
    Object.defineProperty(target.prototype, method, descriptor);
  }

  it('runs the handler after acquiring the lease and releases it', async () => {
    class Worker {
      logger = { debug: jest.fn(), warn: jest.fn(), error: jest.fn() } as any;
      ran = false;
      prisma = {
        $queryRaw: jest.fn().mockResolvedValue([{ ownerToken: 'owner-1' }]),
        $executeRaw: jest.fn().mockResolvedValue(1),
      };
      async run() { this.ran = true; }
    }
    decorate(Worker, 'run', 'test.worker');
    const worker = new Worker();
    await worker.run();
    expect(worker.ran).toBe(true);
    expect(worker.prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(worker.prisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('skips the handler when another instance owns the lease', async () => {
    class Worker {
      logger = { debug: jest.fn(), warn: jest.fn(), error: jest.fn() } as any;
      ran = false;
      prisma = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        $executeRaw: jest.fn().mockResolvedValue(1),
      };
      async run() { this.ran = true; }
    }
    decorate(Worker, 'run', 'test.worker');
    const worker = new Worker();
    await worker.run();
    expect(worker.ran).toBe(false);
    expect(worker.logger.debug).toHaveBeenCalledWith('scheduler.skip lock=test.worker reason=already-running');
    expect(worker.prisma.$executeRaw).not.toHaveBeenCalled();
  });
});
