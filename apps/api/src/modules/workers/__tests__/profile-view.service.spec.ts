import { ProfileViewService } from '../profile-view.service';
import { profileViewerKey } from '../profile-view-key';
import { amsterdamDateOnly } from '../zoned-date';

describe('ProfileViewService', () => {
  let prisma: any;
  let service: ProfileViewService;

  const validEmployer = {
    id: 'employer-1',
    deletedAt: null,
    verificationStatus: 'BASIC_VERIFIED',
    user: { status: 'ACTIVE', emailVerified: true, gdprFlags: null },
  };

  beforeEach(() => {
    prisma = {
      employer: { findUnique: jest.fn() },
      profileViewDaily: {
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    service = new ProfileViewService(prisma);
  });

  it('records one daily row with a pseudonymous viewer key', async () => {
    prisma.employer.findUnique.mockResolvedValue(validEmployer);

    await service.record('worker-1', 'employer-1', { requireVerified: true });

    const expectedKey = profileViewerKey('employer-1');
    const expectedDate = amsterdamDateOnly();
    expect(prisma.profileViewDaily.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.profileViewDaily.upsert).toHaveBeenCalledWith({
      where: {
        workerId_viewerKey_viewDate: {
          workerId: 'worker-1',
          viewerKey: expectedKey,
          viewDate: expectedDate,
        },
      },
      update: { lastViewedAt: expect.any(Date) },
      create: {
        workerId: 'worker-1',
        viewerKey: expectedKey,
        viewDate: expectedDate,
      },
    });
    expect(expectedKey).toMatch(/^[a-f0-9]{64}$/);
  });

  it('skips an unverified employer when requireVerified is set', async () => {
    prisma.employer.findUnique.mockResolvedValue({
      ...validEmployer,
      verificationStatus: 'PENDING',
    });

    await service.record('worker-1', 'employer-1', { requireVerified: true });

    expect(prisma.profileViewDaily.upsert).not.toHaveBeenCalled();
  });

  it('skips deleted, inactive, unverified-email and restricted employers', async () => {
    const cases = [
      { ...validEmployer, deletedAt: new Date() },
      { ...validEmployer, user: { ...validEmployer.user, status: 'SUSPENDED' } },
      { ...validEmployer, user: { ...validEmployer.user, emailVerified: false } },
      {
        ...validEmployer,
        user: {
          ...validEmployer.user,
          gdprFlags: { processingRestricted: true },
        },
      },
    ];

    for (const employer of cases) {
      prisma.employer.findUnique.mockResolvedValue(employer);
      await service.record('worker-1', 'employer-1');
    }

    expect(prisma.profileViewDaily.upsert).not.toHaveBeenCalled();
  });

  it('never throws when the write fails', async () => {
    prisma.employer.findUnique.mockResolvedValue(validEmployer);
    prisma.profileViewDaily.upsert.mockRejectedValue(new Error('db down'));

    await expect(
      service.record('worker-1', 'employer-1', { requireVerified: true }),
    ).resolves.toBeUndefined();
  });

  it('deletes a worker/employer pair by the same viewer key', async () => {
    await service.deleteForEmployer('worker-1', 'employer-1');

    expect(prisma.profileViewDaily.deleteMany).toHaveBeenCalledWith({
      where: { workerId: 'worker-1', viewerKey: profileViewerKey('employer-1') },
    });
  });

  it('deletes all rows for a worker', async () => {
    await service.deleteForWorker('worker-1');

    expect(prisma.profileViewDaily.deleteMany).toHaveBeenCalledWith({
      where: { workerId: 'worker-1' },
    });
  });
});
