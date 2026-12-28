import { buildNudgeReport, calculateCompleteness } from '../profile-completeness';

describe('profile-completeness', () => {
  const fullNonSensitive = {
    yearsOfExperience: 5,
    primaryTrade: 'Electrician',
    availability: 'IMMEDIATE',
    headline: 'Senior electrician',
    desiredSalaryMin: 3000,
    desiredSalaryMax: 4500,
    specializations: ['RESIDENTIAL_INSTALLATIONS'],
    skills: [1, 2, 3, 4, 5],
    certifications: [1, 2],
    languages: [1],
    education: [1],
    projectExperiences: [1],
    employmentTypes: ['FULL_TIME'],
    workSchedulePrefs: ['DAY'],
    industryPrefs: ['CONSTRUCTION'],
    careerPriorities: ['SALARY'],
    hasDrivingLicense: true,
    travelDistanceKm: 30,
    summary: 'Experienced electrician.',
    noticePeriodDays: 30,
  };

  describe('calculateCompleteness (platform score)', () => {
    it('returns 0 for an empty profile', () => {
      expect(calculateCompleteness({})).toBe(0);
    });

    it('returns 100 for a complete profile including sensitive fields', () => {
      expect(
        calculateCompleteness({
          ...fullNonSensitive,
          workAuthorization: 'EU_CITIZEN',
          profileVisibility: 'ALL_VERIFIED',
        }),
      ).toBe(100);
    });

    it('preserves the historical quirk: NOT_AVAILABLE and null notice period still score', () => {
      expect(
        calculateCompleteness({
          availability: 'NOT_AVAILABLE',
          noticePeriodDays: null,
        }),
      ).toBe(5); // 3 availability + 2 notice period
    });

    it('scores two skills at 5 and one certification at 8', () => {
      expect(
        calculateCompleteness({ skills: [1, 2], certifications: [1] }),
      ).toBe(13);
    });
  });

  describe('buildNudgeReport (email/dashboard score)', () => {
    it('returns 100 and no gaps for a complete non-sensitive profile', () => {
      const report = buildNudgeReport(fullNonSensitive);
      expect(report.score).toBe(100);
      expect(report.complete).toBe(true);
      expect(report.gaps).toHaveLength(0);
    });

    it('excludes work authorization and profile visibility from both score and gaps', () => {
      const without = buildNudgeReport(fullNonSensitive);
      const withSensitive = buildNudgeReport({
        ...fullNonSensitive,
        workAuthorization: 'EU_CITIZEN',
        profileVisibility: 'HIDDEN',
      });

      expect(withSensitive.score).toBe(without.score);
      const codes = withSensitive.gaps.map((g) => g.code);
      expect(codes).not.toContain('work_authorization');
      expect(codes).not.toContain('profile_visibility');
    });

    it('treats NOT_AVAILABLE availability and a null notice period as gaps', () => {
      const report = buildNudgeReport({
        availability: 'NOT_AVAILABLE',
        noticePeriodDays: null,
      });
      const codes = report.gaps.map((g) => g.code);
      expect(codes).toContain('availability');
      expect(codes).toContain('notice_period');
    });

    it('reports remaining skill points and the target count', () => {
      const report = buildNudgeReport({ ...fullNonSensitive, skills: [1, 2] });
      const skills = report.gaps.find((g) => g.code === 'skills');
      expect(skills).toEqual({ code: 'skills', points: 10, current: 2, target: 5 });
    });

    it('returns 0 for an empty profile', () => {
      const report = buildNudgeReport({});
      expect(report.score).toBe(0);
      expect(report.complete).toBe(false);
      expect(report.gaps.length).toBeGreaterThan(0);
    });
  });
});
