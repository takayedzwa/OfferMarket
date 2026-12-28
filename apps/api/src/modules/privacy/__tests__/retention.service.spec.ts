import { RetentionService } from '../retention.service';

describe('RetentionService — profile-view and outbox purge', () => {
  let prisma: any;
  let service: RetentionService;

  beforeEach(() => {
    prisma = {
      profileViewDaily: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
      emailOutbox: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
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

  it('deletes only terminal outbox rows older than 90 days', async () => {
    const count = await service.purgeOldEmailOutbox();

    expect(count).toBe(2);
    const where = prisma.emailOutbox.deleteMany.mock.calls[0][0].where;
    expect(where.status).toEqual({ in: ['sent', 'failed', 'suppressed'] });
    expect(where.updatedAt.lt).toBeInstanceOf(Date);
  });
});
