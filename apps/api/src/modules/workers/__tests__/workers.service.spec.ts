import { Test, TestingModule } from '@nestjs/testing';
import { WorkersService } from '../workers.service';
import { ProfileViewService } from '../profile-view.service';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * Mock Prisma Service for unit tests
 */
class MockPrismaService {
  worker = {
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
  };
  region = {
    findUnique: jest.fn(),
    findMany: jest.fn(),
  };
  blockedCompany = {
    findFirst: jest.fn(),
    upsert: jest.fn(),
  };
  employer = {
    findUnique: jest.fn(),
  };
  visibleCompany = {
    findUnique: jest.fn(),
  };
}

describe('WorkersService', () => {
  let service: WorkersService;
  let prisma: MockPrismaService;
  let profileViews: {
    record: jest.Mock;
    deleteForEmployer: jest.Mock;
    deleteForWorker: jest.Mock;
  };

  const mockWorkerData = {
    id: 'worker-1',
    userId: 'user-1',
    publicId: 'W-123',
    headline: 'Electrician',
    primaryTrade: 'Electrician',
    yearsOfExperience: 5,
    availability: 'IMMEDIATE',
    hasDrivingLicense: true,
    hasOwnVehicle: true,
    travelDistanceKm: 30,
    workAuthorization: 'EU_CITIZEN',
    specializations: ['RESIDENTIAL_INSTALLATIONS'],
    employmentTypes: ['FULL_TIME'],
    profileVisibility: 'ALL_VERIFIED',
    deletedAt: null,
    reputationScore: 80,
    safetyScore: 90,
    profileCompletenessPct: 75,
    lastActive: new Date(),
    desiredSalaryRange: { min: 3000, max: 5000 },
    region: { id: 'region-1', name: 'Rotterdam', province: 'Zuid-Holland', type: 'CITY' },
    skills: [{ id: 'skill-1', skill: { name: 'Wiring' }, level: 'INTERMEDIATE', yearsOfExperience: 3, isVerified: true, isPrimary: false }],
    certifications: [],
    languages: [{ language: 'Dutch', level: 'B2' }, { language: 'English', level: 'C1' }],
    education: [],
    projectExperiences: [],
  };

  beforeEach(async () => {
    prisma = new MockPrismaService();
    profileViews = {
      record: jest.fn().mockResolvedValue(undefined),
      deleteForEmployer: jest.fn().mockResolvedValue(undefined),
      deleteForWorker: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkersService,
        { provide: PrismaService, useValue: prisma },
        { provide: ProfileViewService, useValue: profileViews },
      ],
    }).compile();

    service = module.get<WorkersService>(WorkersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================================
  // SEARCH WORKERS — REGION FILTER
  // ============================================================================

  describe('searchWorkers — region filter', () => {
    it('should use descendant and ancestor IDs for region filter', async () => {
      // Mock region hierarchy: province → 2 cities
      const provinceRegion = { id: 'province-1', name: 'Zuid-Holland', type: 'PROVINCE', parentId: 'country-1' };
      const city1 = { id: 'city-1', type: 'CITY' };
      const city2 = { id: 'city-2', type: 'CITY' };
      const countryRegion = { id: 'country-1', name: 'Netherlands', type: 'COUNTRY', parentId: null };

      // getDescendantIds: findUnique for province, findMany for children
      prisma.region.findUnique
        .mockResolvedValueOnce(provinceRegion); // for getDescendantIds
      prisma.region.findMany
        .mockResolvedValueOnce([city1, city2]); // children of province

      // getAncestorIds: findUnique for province → country
      prisma.region.findUnique
        .mockResolvedValueOnce(provinceRegion) // start: province
        .mockResolvedValueOnce(countryRegion); // parent: country (parentId: null → stop)

      prisma.worker.findMany.mockResolvedValueOnce([mockWorkerData]);
      prisma.worker.count.mockResolvedValueOnce(1);

      await service.searchWorkers({ regionId: 'province-1' });

      // Verify the region filter includes descendants + ancestors
      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      const regionIds = whereCall.where.regionId.in;
      expect(regionIds).toContain('province-1');
      expect(regionIds).toContain('city-1');
      expect(regionIds).toContain('city-2');
      expect(regionIds).toContain('country-1');
    });

    it('should deduplicate region IDs', async () => {
      // Province that is also in the ancestor list (overlapping IDs)
      const cityRegion = { id: 'city-1', name: 'Rotterdam', type: 'CITY', parentId: 'province-1' };

      // getDescendantIds for city: just [city-1]
      prisma.region.findUnique.mockResolvedValueOnce(cityRegion);
      // getAncestorIds: city → province, province → country
      prisma.region.findUnique
        .mockResolvedValueOnce(cityRegion) // start: city
        .mockResolvedValueOnce({ id: 'province-1', name: 'ZH', type: 'PROVINCE', parentId: 'country-1' })
        .mockResolvedValueOnce({ id: 'country-1', name: 'NL', type: 'COUNTRY', parentId: null });

      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ regionId: 'city-1' });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      const regionIds = whereCall.where.regionId.in;
      // Should be deduplicated: city-1 appears only once
      const city1Count = regionIds.filter((id: string) => id === 'city-1').length;
      expect(city1Count).toBe(1);
    });

    it('should not apply region filter when regionId is undefined', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({});

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.regionId).toBeUndefined();
      // Should not call region lookups
      expect(prisma.region.findUnique).not.toHaveBeenCalled();
      expect(prisma.region.findMany).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // SEARCH WORKERS — LANGUAGE FILTER
  // ============================================================================

  describe('searchWorkers — language filter with minimum level', () => {
    it('should include qualifying levels from B2 upward', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'Dutch', level: 'B2' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages).toEqual({
        some: {
          language: { equals: 'Dutch', mode: 'insensitive' },
          level: { in: ['B2', 'C1', 'C2', 'NATIVE'] },
        },
      });
    });

    it('should include all levels from A1', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'English', level: 'A1' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages.some.level.in).toEqual(
        ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'NATIVE'],
      );
    });

    it('should include only NATIVE when min level is NATIVE', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'Dutch', level: 'NATIVE' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages.some.level.in).toEqual(['NATIVE']);
    });

    it('should use case-insensitive language matching with languageMinLevel', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'dutch', level: 'B1' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages.some.language).toEqual({
        equals: 'dutch',
        mode: 'insensitive',
      });
    });

    it('should not apply language filter when level is not recognized', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'Dutch', level: 'UNKNOWN_LEVEL' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages).toBeUndefined();
    });
  });

  describe('searchWorkers — language-only filter', () => {
    it('should match language at any level with languageFilter', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageFilter: { language: 'English' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages).toEqual({
        some: {
          language: { equals: 'English', mode: 'insensitive' },
        },
      });
    });

    it('should use case-insensitive matching with languageFilter', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageFilter: { language: 'dutch' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages.some.language).toEqual({
        equals: 'dutch',
        mode: 'insensitive',
      });
    });

    it('should prefer languageMinLevel over languageFilter when both are provided', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({
        languageMinLevel: { language: 'Dutch', level: 'B2' },
        languageFilter: { language: 'Dutch' },
      });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      // languageMinLevel takes precedence (checked first with `if/else if`)
      expect(whereCall.where.languages.some.level).toEqual({ in: ['B2', 'C1', 'C2', 'NATIVE'] });
      expect(whereCall.where.languages.some.language).toEqual({
        equals: 'Dutch',
        mode: 'insensitive',
      });
    });

    it('should not apply any language filter when neither is provided', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({});

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.languages).toBeUndefined();
    });
  });

  // ============================================================================
  // SEARCH WORKERS — PAGINATION
  // ============================================================================

  describe('searchWorkers — pagination', () => {
    it('should use default page=1 and limit=20', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({});

      const findManyCall = prisma.worker.findMany.mock.calls[0][0];
      expect(findManyCall.skip).toBe(0);
      expect(findManyCall.take).toBe(20);
    });

    it('should calculate skip from custom page and limit', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(50);

      await service.searchWorkers({ page: 3, limit: 10 });

      const findManyCall = prisma.worker.findMany.mock.calls[0][0];
      expect(findManyCall.skip).toBe(20); // (3-1) * 10
      expect(findManyCall.take).toBe(10);
    });

    it('should return pagination metadata', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([mockWorkerData]);
      prisma.worker.count.mockResolvedValueOnce(25);

      const result = await service.searchWorkers({ page: 1, limit: 20 });

      expect(result.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 25,
        totalPages: 2, // Math.ceil(25/20)
      });
    });
  });

  // ============================================================================
  // SEARCH WORKERS — OTHER FILTERS
  // ============================================================================

  describe('searchWorkers — other filters', () => {
    it('should filter by trade', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ trade: 'Electrician' });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.primaryTrade).toBe('Electrician');
    });

    it('should filter by availability', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ availability: 'IMMEDIATE' });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.availability).toBe('IMMEDIATE');
    });

    it('should filter by experience range', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ minExperience: 2, maxExperience: 10 });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.yearsOfExperience).toEqual({ gte: 2, lte: 10 });
    });

    it('should filter by specializations', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ specializations: ['INDUSTRIAL_INSTALLATIONS', 'PLC_SYSTEMS'] });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.specializations).toEqual({ hasEvery: ['INDUSTRIAL_INSTALLATIONS', 'PLC_SYSTEMS'] });
    });

    it('should filter by hasDrivingLicense', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ hasDrivingLicense: true });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.hasDrivingLicense).toBe(true);
    });

    it('should filter by employmentTypes', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({ employmentTypes: ['FULL_TIME', 'PART_TIME'] });

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.employmentTypes).toEqual({ hasEvery: ['FULL_TIME', 'PART_TIME'] });
    });

    it('should always filter by deletedAt: null and profileVisibility: ALL_VERIFIED', async () => {
      prisma.worker.findMany.mockResolvedValueOnce([]);
      prisma.worker.count.mockResolvedValueOnce(0);

      await service.searchWorkers({});

      const whereCall = prisma.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.deletedAt).toBeNull();
      expect(whereCall.where.profileVisibility).toBe('ALL_VERIFIED');
    });
  });

  // ============================================================================
  // SEARCH WORKERS — ANONYMIZATION
  // ============================================================================

  describe('searchWorkers — anonymous profile', () => {
    it('should strip userId, postalCode, and deletedAt from results', async () => {
      const workerWithSensitive = {
        ...mockWorkerData,
        postalCode: '1234AB',
      };
      prisma.worker.findMany.mockResolvedValueOnce([workerWithSensitive]);
      prisma.worker.count.mockResolvedValueOnce(1);

      const result = await service.searchWorkers({});

      const profile = result.workers[0];
      expect(profile).not.toHaveProperty('userId');
      expect(profile).not.toHaveProperty('postalCode');
      expect(profile).not.toHaveProperty('deletedAt');
    });
  });

  // ============================================================================
  // NURSE VERTICAL FEATURE FLAG (ENABLE_NURSE_VERTICAL)
  // ============================================================================

  // The flag is a module-level constant evaluated at import time, so each
  // case re-imports a fresh module copy under the desired env value.
  describe('nurse vertical feature flag', () => {
    const ORIG_ENV = process.env.ENABLE_NURSE_VERTICAL;

    afterEach(() => {
      if (ORIG_ENV === undefined) {
        delete process.env.ENABLE_NURSE_VERTICAL;
      } else {
        process.env.ENABLE_NURSE_VERTICAL = ORIG_ENV;
      }
      jest.resetModules();
    });

    async function freshService(): Promise<WorkersService> {
      const { WorkersService: Fresh } = await import('../workers.service');
      const Ctor = Fresh as unknown as new (prisma: unknown) => WorkersService;
      return new Ctor(new MockPrismaService());
    }

    it('hides Nurse from the trades list by default (vertical disabled)', async () => {
      const svc = await freshService();
      const trades = await svc.getAvailableTrades();

      expect(trades.trades.find((t) => t.value === 'Nurse')).toBeUndefined();
      expect(trades.currentlyAvailable.find((t) => t.value === 'Nurse')).toBeUndefined();
      expect(trades.comingSoon.find((t) => t.value === 'Nurse')).toBeUndefined();
      // The electrical trades remain untouched
      expect(trades.currentlyAvailable.some((t) => t.value === 'Electrician')).toBe(true);
    });

    it('lists Nurse with ENABLE_NURSE_VERTICAL=true', async () => {
      process.env.ENABLE_NURSE_VERTICAL = 'true';
      jest.resetModules();
      const svc = await freshService();
      const trades = await svc.getAvailableTrades();

      const nurse = trades.currentlyAvailable.find((t) => t.value === 'Nurse');
      expect(nurse).toEqual({ value: 'Nurse', label: 'Nurse', available: true });
    });

    it('refuses trade=Nurse outright while disabled, without touching the DB', async () => {
      const svc = await freshService();
      const prismaMock = (svc as unknown as { prisma: MockPrismaService }).prisma;
      prismaMock.worker.findMany.mockResolvedValueOnce([]);
      prismaMock.worker.count.mockResolvedValueOnce(0);

      const result = await svc.searchWorkers({ trade: 'Nurse' });

      expect(result.workers).toEqual([]);
      expect(result.pagination.total).toBe(0);
      expect(prismaMock.worker.findMany).not.toHaveBeenCalled();
    });

    it('excludes nurse profiles from the default public listing while disabled', async () => {
      const svc = await freshService();
      const prismaMock = (svc as unknown as { prisma: MockPrismaService }).prisma;
      prismaMock.worker.findMany.mockResolvedValueOnce([]);
      prismaMock.worker.count.mockResolvedValueOnce(0);

      await svc.searchWorkers({});

      const whereCall = prismaMock.worker.findMany.mock.calls[0][0];
      expect(whereCall.where.primaryTrade).toEqual({ not: 'Nurse' });
    });
  });

  // ============================================================================
  // PUBLIC PROFILE — VIEW CAPTURE
  // ============================================================================

  describe('getPublicProfile — profile view capture', () => {
    const employerId = 'employer-1';

    beforeEach(() => {
      prisma.worker.findUnique.mockResolvedValue(mockWorkerData);
      prisma.blockedCompany.findFirst.mockResolvedValue(null);
      prisma.visibleCompany.findUnique.mockResolvedValue(null);
      prisma.employer.findUnique.mockResolvedValue({
        id: 'employer-1',
        verificationStatus: 'BASIC_VERIFIED',
      });
    });

    it('records a view after the ALL_VERIFIED checks pass', async () => {
      await service.getPublicProfile('W-123', employerId);

      expect(profileViews.record).toHaveBeenCalledWith('worker-1', employerId, {
        requireVerified: true,
      });
    });

    it('records a view for an allowed SELECTED_COMPANIES employer', async () => {
      prisma.worker.findUnique.mockResolvedValue({
        ...mockWorkerData,
        profileVisibility: 'SELECTED_COMPANIES',
      });
      prisma.visibleCompany.findUnique.mockResolvedValue({ id: 'grant-1' });

      await service.getPublicProfile('W-123', employerId);

      expect(profileViews.record).toHaveBeenCalledWith('worker-1', employerId, {
        requireVerified: false,
      });
    });

    it('does not record for a HIDDEN profile', async () => {
      prisma.worker.findUnique.mockResolvedValue({
        ...mockWorkerData,
        profileVisibility: 'HIDDEN',
      });

      await expect(service.getPublicProfile('W-123', employerId)).rejects.toThrow(
        'Profile not found',
      );
      expect(profileViews.record).not.toHaveBeenCalled();
    });

    it('does not record for a blocked employer', async () => {
      prisma.blockedCompany.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(service.getPublicProfile('W-123', employerId)).rejects.toThrow(
        'Profile not found',
      );
      expect(profileViews.record).not.toHaveBeenCalled();
    });

    it('does not record for SELECTED_COMPANIES without a grant', async () => {
      prisma.worker.findUnique.mockResolvedValue({
        ...mockWorkerData,
        profileVisibility: 'SELECTED_COMPANIES',
      });

      await expect(service.getPublicProfile('W-123', employerId)).rejects.toThrow(
        'Profile not found',
      );
      expect(profileViews.record).not.toHaveBeenCalled();
    });

    it('does not expose an ALL_VERIFIED profile to an unverified employer', async () => {
      prisma.employer.findUnique.mockResolvedValue({
        id: 'employer-1',
        verificationStatus: 'PENDING',
      });

      await expect(service.getPublicProfile('W-123', employerId)).rejects.toThrow(
        'Profile not found',
      );
      expect(profileViews.record).not.toHaveBeenCalled();
    });
  });

  // ============================================================================
  // BLOCK COMPANY — USER ID → WORKER ID RESOLUTION
  // ============================================================================

  describe('blockCompany', () => {
    it('resolves the worker by userId and uses worker.id for the block and view deletion', async () => {
      prisma.worker.findUnique.mockResolvedValue({ id: 'worker-1', userId: 'user-1' });
      prisma.employer.findUnique.mockResolvedValue({ id: 'employer-1' });
      prisma.blockedCompany.upsert.mockResolvedValue({ id: 'block-1' });

      await service.blockCompany('user-1', 'employer-1', 'reason');

      expect(prisma.worker.findUnique).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
      expect(prisma.blockedCompany.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            workerId_employerId: { workerId: 'worker-1', employerId: 'employer-1' },
          },
          create: expect.objectContaining({
            workerId: 'worker-1',
            employerId: 'employer-1',
          }),
        }),
      );
      expect(profileViews.deleteForEmployer).toHaveBeenCalledWith('worker-1', 'employer-1');
    });
  });
});