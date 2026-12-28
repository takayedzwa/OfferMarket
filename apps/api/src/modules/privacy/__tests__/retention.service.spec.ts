import { RetentionService } from '../retention.service';

describe('RetentionService — profile-view and outbox purge', () => {
  let prisma: any;
  let service: RetentionService;

  beforeEach(() => {
    prisma = {
      profileViewDaily: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
      emailOutbox: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
      digestSend: { deleteMany: jest.fn().mockResolvedValue({ count: 4 }) },
      digestRun: { deleteMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    service = new RetentionService(prisma, {} as any, {} as any);
  });

  it('deletes profile-view rows older than 90 days', async () => {
    const count = await service.purgeOldProfileViews();

    expect(count).toBe(3);
    const where = prisma.profileViewDaily.deleteMany.mock.calls[0][0].where;
    const cutoff = where.viewDate.lt as Date;
    const ageDays = Math.round((Date.now() - cutoff.getTime()) / 86_400_000);
    expect(ageDays).toBeGreaterThanOrEqual(89);
    expect(ageDays).toBeLessThanOrEqual(91);
  });

  it('deletes any stale outbox row older than 90 days', async () => {
    const count = await service.purgeOldEmailOutbox();

    expect(count).toBe(2);
    const where = prisma.emailOutbox.deleteMany.mock.calls[0][0].where;
    expect(where.status).toBeUndefined();
    expect(where.updatedAt.lt).toBeInstanceOf(Date);
  });

  it('deletes digest send and run audit rows older than 1 year', async () => {
    const count = await service.purgeOldDigestLogs();

    expect(count).toBe(5);
    expect(prisma.digestSend.deleteMany).toHaveBeenCalledTimes(1);
    expect(prisma.digestRun.deleteMany).toHaveBeenCalledTimes(1);
    const cutoff = prisma.digestSend.deleteMany.mock.calls[0][0].where.createdAt.lt as Date;
    expect(cutoff).toBeInstanceOf(Date);
    expect(new Date().getTime() - cutoff.getTime()).toBeGreaterThan(360 * 86_400_000);
  });

  it('erasure deletes outbox and suppression rows for the real address', async () => {
    const model = () => ({
      findUnique: jest.fn().mockResolvedValue({ email: ' Real@Example.com ' }),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      create: jest.fn().mockResolvedValue({}),
    });
    const models = new Map<string, ReturnType<typeof model>>();
    const tx: any = new Proxy(
      {},
      {
        get: (_target, key: string) => {
          if (!models.has(key)) models.set(key, model());
          return models.get(key);
        },
      },
    );
    prisma.$transaction = jest.fn(async (fn: any) => fn(tx));

    await service.executeUserDeletion('user-1', 'deletion-1');

    expect(tx.emailOutbox.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(tx.emailSuppression.deleteMany).toHaveBeenCalledWith({
      where: { email: 'real@example.com' },
    });
  });
});
