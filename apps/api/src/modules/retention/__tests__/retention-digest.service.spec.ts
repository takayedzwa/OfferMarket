import { digestCohortBucket } from '../digest-cohort';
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

  const setConfig = (
    overrides: Partial<Record<'enabled' | 'dryRun' | 'maxRecipients' | 'holdoutPct', unknown>> = {},
  ) =>
    config.load.mockResolvedValue({
      enabled: true,
      dryRun: false,
      maxRecipients: 0,
      holdoutPct: 0,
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
    config = {
      load: jest.fn().mockResolvedValue({
        enabled: true,
        dryRun: false,
        maxRecipients: 0,
        holdoutPct: 0,
      }),
    };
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

  it('cannot force a live run while the configured dry-run is on', async () => {
    setConfig({ dryRun: true });

    const result = await service.runWeekly(NOW, { dryRun: false });

    expect(result.dryRun).toBe(true);
    expect(prisma.digestSend.create).not.toHaveBeenCalled();
    expect(notifications.createRetentionDigest).not.toHaveBeenCalled();
  });

  it('records the admin actor on a manual run', async () => {
    await service.runWeekly(NOW, { triggeredBy: 'admin-1' });

    expect(prisma.digestRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ triggeredBy: 'admin-1' }),
      }),
    );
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

  it('samples canary recipients by hash instead of taking the oldest accounts', async () => {
    setConfig({ maxRecipients: 2 });
    prisma.user.findMany.mockResolvedValue([
      candidate({ id: 'user-1' }),
      candidate({ id: 'user-2' }),
      candidate({ id: 'user-3' }),
      candidate({ id: 'user-4' }),
    ]);

    const result = await service.runWeekly(NOW);

    const selected = prisma.digestSend.create.mock.calls
      .map(([arg]: any[]) => arg.data.userId)
      .filter(Boolean);
    const expected = ['user-1', 'user-2', 'user-3', 'user-4']
      .sort(
        (a, b) =>
          digestCohortBucket(a) - digestCohortBucket(b) || a.localeCompare(b),
      )
      .slice(0, 2);

    expect(new Set(selected)).toEqual(new Set(expected));
    expect(result.sent).toBe(2);
    expect(result.skipped['max-recipients']).toBe(2);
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
    // A weekly holdout row counts as recent weekly exposure too, so the
    // monthly treated and holdout cohorts stay comparable.
    expect(prisma.digestSend.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          digestType: 'weekly',
          OR: expect.arrayContaining([
            expect.objectContaining({ status: 'sent' }),
            expect.objectContaining({ status: 'holdout' }),
          ]),
        }),
      }),
    );
  });

  it('upgrades a holdout row to a real claim when the holdout percentage drops', async () => {
    prisma.digestSend.findUnique.mockResolvedValue({ id: 'claim-1', status: 'holdout' });

    const result = await service.runWeekly(NOW);

    expect(prisma.digestSend.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'claim-1' },
        data: expect.objectContaining({ status: 'claimed' }),
      }),
    );
    expect(result.sent).toBe(1);
    expect(notifications.createRetentionDigest).toHaveBeenCalled();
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

  it('records holdout users without sending', async () => {
    setConfig({ holdoutPct: 100 });
    const result = await service.runWeekly(NOW);

    expect(result.holdout).toBe(1);
    expect(result.sent).toBe(0);
    expect(result.wouldSend).toBe(0);
    expect(prisma.digestSend.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'holdout',
          reason: 'holdout',
          nudgeSent: false,
        }),
      }),
    );
    expect(notifications.createRetentionDigest).not.toHaveBeenCalled();
  });

  it('does not write holdout rows during a dry run', async () => {
    setConfig({ dryRun: true, holdoutPct: 100 });
    const result = await service.runWeekly(NOW);

    expect(result.holdout).toBe(1);
    expect(result.wouldSend).toBe(0);
    expect(prisma.digestSend.create).not.toHaveBeenCalled();
    expect(notifications.createRetentionDigest).not.toHaveBeenCalled();
  });
});
