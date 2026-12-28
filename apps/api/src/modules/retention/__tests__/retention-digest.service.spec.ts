import { RetentionDigestService } from '../retention-digest.service';

const NOW = new Date('2026-12-28T08:00:00Z');

const candidate = (overrides: Record<string, unknown> = {}) => ({
  id: 'user-1',
  digestFrequency: 'AUTO',
  status: 'ACTIVE',
  emailVerified: true,
  deletedAt: null,
  lastLoginAt: new Date('2026-12-27T12:00:00Z'),
  createdAt: new Date('2026-11-01T00:00:00Z'),
  gdprFlags: { processingRestricted: false },
  consents: [
    { consentType: 'EMAIL_NOTIFICATIONS', status: 'GIVEN' },
    { consentType: 'RETENTION_DIGEST', status: 'GIVEN' },
  ],
  worker: {
    id: 'worker-1',
    profileVisibility: 'ALL_VERIFIED',
    primaryTrade: 'Electrician',
    deletedAt: null,
  },
  ...overrides,
});

const stats = {
  workerId: 'worker-1',
  profileVisibility: 'ALL_VERIFIED',
  selectedCompanyCount: 0,
  uniqueViewers: 7,
  viewersGated: false,
  gatedReason: null,
  offersReceived: 2,
  offersAwaitingResponse: 1,
  nudgeScore: 65,
  nudgeComplete: false,
  nudgeGaps: [{ code: 'skills', points: 10, current: 2, target: 5 }],
  hasActivity: true,
};

describe('RetentionDigestService', () => {
  let prisma: any;
  let config: { load: jest.Mock };
  let statsService: { getDigestStats: jest.Mock };
  let notifications: { createRetentionDigest: jest.Mock };
  let service: RetentionDigestService;

  const setConfig = (overrides: Partial<Record<'enabled' | 'dryRun' | 'maxRecipients', unknown>> = {}) =>
    config.load.mockResolvedValue({
      enabled: true,
      dryRun: false,
      maxRecipients: 0,
      ...overrides,
    });

  beforeEach(() => {
    prisma = {
      user: { findMany: jest.fn().mockResolvedValue([candidate()]) },
      digestSend: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'claim-1' }),
        update: jest.fn().mockResolvedValue({ id: 'claim-1' }),
      },
      digestRun: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'run-1' }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    config = { load: jest.fn().mockResolvedValue({ enabled: true, dryRun: false, maxRecipients: 0 }) };
    statsService = { getDigestStats: jest.fn().mockResolvedValue(stats) };
    notifications = {
      createRetentionDigest: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };
    service = new RetentionDigestService(
      prisma,
      config as any,
      statsService as any,
      notifications as any,
    );
  });

  it('does nothing when disabled', async () => {
    setConfig({ enabled: false });
    const result = await service.runWeekly(NOW);

    expect(result.enabled).toBe(false);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    expect(prisma.digestRun.create).not.toHaveBeenCalled();
  });

  it('dry-run computes eligibility and writes nothing', async () => {
    setConfig({ dryRun: true });
    const result = await service.runWeekly(NOW);

    expect(result.dryRun).toBe(true);
    expect(result.eligible).toBe(1);
    expect(result.wouldSend).toBe(1);
    expect(result.sent).toBe(0);
    expect(prisma.digestSend.create).not.toHaveBeenCalled();
    expect(prisma.digestRun.create).not.toHaveBeenCalled();
    expect(notifications.createRetentionDigest).not.toHaveBeenCalled();
  });

  it('claims and enqueues one digest per eligible user', async () => {
    const result = await service.runWeekly(NOW);

    expect(result.candidates).toBe(1);
    expect(result.eligible).toBe(1);
    expect(result.sent).toBe(1);
    expect(prisma.digestRun.create).toHaveBeenCalledTimes(1);
    expect(prisma.digestSend.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          digestType: 'weekly',
          status: 'claimed',
          nudgeSent: true,
        }),
      }),
    );
    expect(notifications.createRetentionDigest).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        cadence: 'weekly',
        includeNudge: true,
      }),
    );
    expect(prisma.digestSend.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'sent', notificationId: 'notif-1' }),
      }),
    );
    expect(prisma.digestRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'completed' }),
      }),
    );
  });

  it('skips a user already claimed for the period', async () => {
    prisma.digestSend.create.mockRejectedValue({ code: 'P2002' });
    const result = await service.runWeekly(NOW);

    expect(result.skipped['already-claimed']).toBe(1);
    expect(result.sent).toBe(0);
    expect(notifications.createRetentionDigest).not.toHaveBeenCalled();
  });

  it('retries a failed claim instead of creating a duplicate', async () => {
    prisma.digestSend.findUnique.mockResolvedValue({ id: 'claim-1', status: 'failed' });
    const result = await service.runWeekly(NOW);

    expect(result.sent).toBe(1);
    expect(prisma.digestSend.create).not.toHaveBeenCalled();
    expect(prisma.digestSend.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'claimed' }),
      }),
    );
    expect(notifications.createRetentionDigest).toHaveBeenCalledTimes(1);
  });

  it('does not run a period that is already completed', async () => {
    prisma.digestRun.findUnique.mockResolvedValue({
      id: 'run-1',
      status: 'completed',
      startedAt: new Date(),
    });

    const result = await service.runWeekly(NOW);

    expect(result.sent).toBe(0);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('respects the canary maxRecipients cap', async () => {
    setConfig({ maxRecipients: 1 });
    prisma.user.findMany.mockResolvedValue([
      candidate({ id: 'user-1' }),
      candidate({ id: 'user-2' }),
    ]);

    const result = await service.runWeekly(NOW);

    expect(result.eligible).toBe(2);
    expect(result.sent).toBe(1);
    expect(result.skipped['max-recipients']).toBe(1);
    expect(prisma.digestSend.create).toHaveBeenCalledTimes(1);
  });

  it('skips a weekly digest with no activity', async () => {
    statsService.getDigestStats.mockResolvedValue({ ...stats, hasActivity: false });
    const result = await service.runWeekly(NOW);

    expect(result.skipped['no-activity']).toBe(1);
    expect(result.sent).toBe(0);
    expect(prisma.digestSend.create).not.toHaveBeenCalled();
  });

  it('skips the monthly run when a weekly digest was sent in the last 30 days', async () => {
    prisma.digestSend.findMany.mockResolvedValue([{ userId: 'user-1' }]);
    const result = await service.runMonthly(NOW);

    expect(result.skipped['monthly-after-weekly']).toBe(1);
    expect(result.sent).toBe(0);
  });

  it('marks a claim skipped when the notification layer declines to enqueue', async () => {
    notifications.createRetentionDigest.mockResolvedValue(undefined);
    const result = await service.runWeekly(NOW);

    expect(result.skipped['enqueue-skipped']).toBe(1);
    expect(prisma.digestSend.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'skipped' }),
      }),
    );
  });

  it('stops the nudge block after four sends', async () => {
    prisma.digestSend.groupBy.mockResolvedValue([
      { userId: 'user-1', _count: { _all: 4 } },
    ]);

    const result = await service.runWeekly(NOW);

    expect(result.sent).toBe(1);
    expect(notifications.createRetentionDigest).toHaveBeenCalledWith(
      expect.objectContaining({ includeNudge: false }),
    );
    expect(prisma.digestSend.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ nudgeSent: false }),
      }),
    );
  });
});
