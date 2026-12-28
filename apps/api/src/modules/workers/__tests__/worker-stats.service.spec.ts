import { WorkerStatsService, VIEW_COUNT_THRESHOLD } from '../worker-stats.service';

describe('WorkerStatsService', () => {
  let prisma: any;
  let service: WorkerStatsService;

  const completeWorker = {
    id: 'worker-1',
    userId: 'user-1',
    deletedAt: null,
    profileVisibility: 'ALL_VERIFIED',
    yearsOfExperience: 5,
    primaryTrade: 'Electrician',
    availability: 'IMMEDIATE',
    headline: 'Senior electrician',
    desiredSalaryMin: 3000,
    desiredSalaryMax: 4500,
    specializations: ['RESIDENTIAL_INSTALLATIONS'],
    skills: [{}, {}, {}, {}, {}],
    certifications: [{}, {}],
    languages: [{}],
    education: [{}],
    projectExperiences: [{}],
    employmentTypes: ['FULL_TIME'],
    workSchedulePrefs: ['DAY'],
    industryPrefs: ['CONSTRUCTION'],
    careerPriorities: ['SALARY'],
    hasDrivingLicense: true,
    travelDistanceKm: 30,
    summary: 'Experienced electrician.',
    noticePeriodDays: 30,
    _count: { visibleCompanies: 3 },
  };

  beforeEach(() => {
    prisma = {
      worker: { findUnique: jest.fn().mockResolvedValue(completeWorker) },
      $queryRaw: jest.fn().mockResolvedValue([{ count: VIEW_COUNT_THRESHOLD + 2 }]),
      offer: { count: jest.fn().mockResolvedValue(0) },
    };
    service = new WorkerStatsService(prisma);
  });

  it('returns exact unique viewers at or above the threshold', async () => {
    prisma.offer.count
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(1);

    const stats = await service.getStats('user-1', 7);

    expect(stats.hasProfile).toBe(true);
    expect(stats.range).toBe('7d');
    expect(stats.uniqueViewers).toBe(VIEW_COUNT_THRESHOLD + 2);
    expect(stats.viewersGated).toBe(false);
    expect(stats.gatedReason).toBeNull();
    expect(stats.offersReceived).toBe(2);
    expect(stats.offersAwaitingResponse).toBe(1);
    expect(stats.nudgeScore).toBe(100);
    expect(stats.nudgeComplete).toBe(true);
    expect(stats.selectedCompanyCount).toBe(3);
  });

  it('gates counts below the threshold', async () => {
    prisma.$queryRaw.mockResolvedValue([{ count: VIEW_COUNT_THRESHOLD - 1 }]);

    const stats = await service.getStats('user-1', 30);

    expect(stats.range).toBe('30d');
    expect(stats.uniqueViewers).toBeNull();
    expect(stats.viewersGated).toBe(true);
    expect(stats.gatedReason).toBe('BELOW_THRESHOLD');
  });

  it('never queries counts for SELECTED_COMPANIES profiles', async () => {
    prisma.worker.findUnique.mockResolvedValue({
      ...completeWorker,
      profileVisibility: 'SELECTED_COMPANIES',
    });

    const stats = await service.getStats('user-1', 7);

    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(stats.uniqueViewers).toBeNull();
    expect(stats.viewersGated).toBe(true);
    expect(stats.gatedReason).toBe('SELECTED_COMPANIES');
  });

  it('never queries counts for HIDDEN profiles', async () => {
    prisma.worker.findUnique.mockResolvedValue({
      ...completeWorker,
      profileVisibility: 'HIDDEN',
    });

    const stats = await service.getStats('user-1', 7);

    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(stats.uniqueViewers).toBeNull();
    expect(stats.gatedReason).toBe('HIDDEN');
  });

  it('returns a typed no-profile response instead of throwing', async () => {
    prisma.worker.findUnique.mockResolvedValue(null);

    const stats = await service.getStats('user-1', 7);

    expect(stats.hasProfile).toBe(false);
    expect(stats.uniqueViewers).toBeNull();
    expect(stats.gatedReason).toBe('NO_PROFILE');
    expect(stats.offersReceived).toBe(0);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
