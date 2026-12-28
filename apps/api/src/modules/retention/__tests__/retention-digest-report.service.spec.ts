import { RetentionDigestReportService } from '../retention-digest-report.service';

function completeWorker(userId: string) {
  return {
    userId,
    yearsOfExperience: 5,
    primaryTrade: 'Electrician',
    availability: 'FULL_TIME',
    headline: 'Senior electrician',
    desiredSalaryMin: 3000,
    desiredSalaryMax: 4500,
    specializations: ['industrial'],
    skills: ['a', 'b', 'c', 'd', 'e'],
    certifications: ['x', 'y'],
    languages: ['nl'],
    education: ['mbo'],
    projectExperiences: ['project'],
    employmentTypes: ['FULL_TIME'],
    workSchedulePrefs: ['DAY'],
    industryPrefs: ['construction'],
    careerPriorities: ['growth'],
    hasDrivingLicense: true,
    travelDistanceKm: 30,
    summary: 'summary',
    noticePeriodDays: 30,
    deletedAt: null,
  };
}

function emptyWorker(userId: string) {
  return {
    userId,
    specializations: [],
    skills: [],
    certifications: [],
    languages: [],
    education: [],
    projectExperiences: [],
    employmentTypes: [],
    workSchedulePrefs: [],
    industryPrefs: [],
    careerPriorities: [],
    deletedAt: null,
  };
}

function makePrisma(overrides: {
  sends?: unknown[];
  outbox?: unknown[];
  workers?: unknown[];
} = {}) {
  return {
    digestSend: {
      findMany: jest.fn().mockResolvedValue(overrides.sends ?? []),
    },
    emailOutbox: {
      findMany: jest.fn().mockResolvedValue(overrides.outbox ?? []),
    },
    worker: {
      findMany: jest.fn().mockResolvedValue(overrides.workers ?? []),
    },
  };
}

describe('RetentionDigestReportService', () => {
  it('summarises sends, delivery and treated-vs-holdout completion', async () => {
    const prisma = makePrisma({
      sends: [
        { userId: 'u1', status: 'sent', notificationId: 'n1', stats: { nudgeScore: 40 } },
        { userId: 'u2', status: 'sent', notificationId: 'n2', stats: { nudgeScore: 60 } },
        { userId: 'u3', status: 'holdout', notificationId: null, stats: { nudgeScore: 20 } },
        { userId: 'u4', status: 'skipped', notificationId: null, stats: null },
        { userId: 'u5', status: 'failed', notificationId: null, stats: null },
        { userId: 'u6', status: 'claimed', notificationId: null, stats: null },
      ],
      outbox: [{ status: 'sent' }, { status: 'pending' }, { status: 'failed' }],
      workers: [completeWorker('u1'), completeWorker('u2'), emptyWorker('u3')],
    });
    const service = new RetentionDigestReportService(prisma as any);

    const report = await service.getReport('weekly', '2026-W52');

    expect(prisma.digestSend.findMany).toHaveBeenCalledWith({
      where: { digestType: 'weekly', periodKey: '2026-W52' },
      select: { userId: true, status: true, notificationId: true, stats: true },
    });
    expect(prisma.emailOutbox.findMany).toHaveBeenCalledWith({
      where: { notificationId: { in: ['n1', 'n2'] } },
      select: { status: true },
    });

    expect(report.sends).toEqual({
      total: 6,
      sent: 2,
      holdout: 1,
      failed: 1,
      skipped: 1,
      claimed: 1,
    });
    expect(report.delivery).toEqual({
      pending: 1,
      sending: 0,
      sent: 1,
      failed: 1,
      suppressed: 0,
    });
    expect(report.completion.treated).toEqual({
      users: 2,
      avgScoreAtSend: 50,
      avgCurrentScore: 100,
      completed: 2,
      completionRate: 100,
    });
    expect(report.completion.holdout).toEqual({
      users: 1,
      avgScoreAtSend: 20,
      avgCurrentScore: 0,
      completed: 0,
      completionRate: 0,
    });
    expect(report.completion.liftPct).toBe(100);
  });

  it('returns nulls when a period has no sends', async () => {
    const service = new RetentionDigestReportService(makePrisma() as any);

    const report = await service.getReport('monthly', '2026-11');

    expect(report.sends.total).toBe(0);
    expect(report.completion.treated.users).toBe(0);
    expect(report.completion.treated.avgScoreAtSend).toBeNull();
    expect(report.completion.treated.completionRate).toBeNull();
    expect(report.completion.liftPct).toBeNull();
    // No notification ids means no outbox query and no worker query.
    expect((service as any).prisma.emailOutbox.findMany).not.toHaveBeenCalled();
    expect((service as any).prisma.worker.findMany).not.toHaveBeenCalled();
  });

  it('leaves lift null when only one cohort is present', async () => {
    const prisma = makePrisma({
      sends: [
        { userId: 'u1', status: 'sent', notificationId: 'n1', stats: { nudgeScore: 30 } },
      ],
      outbox: [{ status: 'sent' }],
      workers: [emptyWorker('u1')],
    });
    const service = new RetentionDigestReportService(prisma as any);

    const report = await service.getReport('weekly', '2026-W52');

    expect(report.completion.treated.completionRate).toBe(0);
    expect(report.completion.holdout.users).toBe(0);
    expect(report.completion.holdout.completionRate).toBeNull();
    expect(report.completion.liftPct).toBeNull();
  });
});
