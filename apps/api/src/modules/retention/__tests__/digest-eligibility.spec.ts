import {
  DigestEligibilityInput,
  evaluateDigestEligibility,
} from '../digest-eligibility';

const NOW = new Date('2026-12-28T08:00:00Z');

const base: DigestEligibilityInput = {
  cadence: 'weekly',
  digestFrequency: 'AUTO',
  status: 'ACTIVE',
  emailVerified: true,
  deletedAt: null,
  processingRestricted: false,
  lastLoginAt: new Date('2026-12-27T12:00:00Z'),
  createdAt: new Date('2026-11-01T00:00:00Z'),
  worker: {
    id: 'worker-1',
    profileVisibility: 'ALL_VERIFIED',
    primaryTrade: 'Electrician',
    deletedAt: null,
  },
  notificationConsent: 'GIVEN',
  nudgeConsentGiven: true,
  hasActivity: true,
  weeklySentWithin30Days: false,
  now: NOW,
  nurseVerticalEnabled: false,
};

const input = (overrides: Partial<DigestEligibilityInput> = {}): DigestEligibilityInput => ({
  ...base,
  ...overrides,
});

describe('evaluateDigestEligibility', () => {
  it('allows an active AUTO worker with activity and nudge consent', () => {
    expect(evaluateDigestEligibility(input())).toEqual({
      eligible: true,
      includeNudge: true,
    });
  });

  it('includes the nudge only when nudge consent is given', () => {
    expect(evaluateDigestEligibility(input({ nudgeConsentGiven: false }))).toEqual({
      eligible: true,
      includeNudge: false,
    });
  });

  it('skips a weekly email with no activity', () => {
    expect(evaluateDigestEligibility(input({ hasActivity: false }))).toEqual({
      eligible: false,
      reason: 'no-activity',
      includeNudge: false,
    });
  });

  it('sends the monthly summary even with no activity', () => {
    expect(
      evaluateDigestEligibility(
        input({ cadence: 'monthly', hasActivity: false }),
      ),
    ).toEqual({ eligible: true, includeNudge: true });
  });

  it('skips the monthly run when a weekly digest went out in the last 30 days', () => {
    expect(
      evaluateDigestEligibility(
        input({ cadence: 'monthly', weeklySentWithin30Days: true }),
      ),
    ).toMatchObject({ eligible: false, reason: 'monthly-after-weekly' });
  });

  it('enforces the cadence preference', () => {
    expect(
      evaluateDigestEligibility(input({ digestFrequency: 'MONTHLY' })),
    ).toMatchObject({ eligible: false, reason: 'cadence-monthly' });
    expect(
      evaluateDigestEligibility(
        input({ cadence: 'monthly', digestFrequency: 'WEEKLY' }),
      ),
    ).toMatchObject({ eligible: false, reason: 'cadence-weekly' });
  });

  it('skips opted-out, hidden, restricted and inactive users', () => {
    expect(evaluateDigestEligibility(input({ digestFrequency: 'OFF' }))).toMatchObject({
      eligible: false,
      reason: 'opted-out',
    });
    expect(
      evaluateDigestEligibility(
        input({
          worker: { ...base.worker!, profileVisibility: 'HIDDEN' },
        }),
      ),
    ).toMatchObject({ eligible: false, reason: 'hidden' });
    expect(evaluateDigestEligibility(input({ processingRestricted: true }))).toMatchObject({
      eligible: false,
      reason: 'processing-restricted',
    });
    expect(evaluateDigestEligibility(input({ status: 'SUSPENDED' }))).toMatchObject({
      eligible: false,
      reason: 'not-active',
    });
    expect(evaluateDigestEligibility(input({ emailVerified: false }))).toMatchObject({
      eligible: false,
      reason: 'email-unverified',
    });
  });

  it('skips a withdrawn EMAIL_NOTIFICATIONS consent but allows EXPIRED (opt-out default)', () => {
    expect(
      evaluateDigestEligibility(input({ notificationConsent: 'WITHDRAWN' })),
    ).toMatchObject({ eligible: false, reason: 'email-consent' });
    expect(
      evaluateDigestEligibility(input({ notificationConsent: 'EXPIRED' })),
    ).toEqual({ eligible: true, includeNudge: true });
  });

  it('skips dormant users and too-new accounts', () => {
    expect(
      evaluateDigestEligibility(
        input({ lastLoginAt: new Date('2026-10-01T00:00:00Z') }),
      ),
    ).toMatchObject({ eligible: false, reason: 'dormant' });
    expect(evaluateDigestEligibility(input({ lastLoginAt: null }))).toMatchObject({
      eligible: false,
      reason: 'dormant',
    });
    expect(
      evaluateDigestEligibility(input({ createdAt: new Date('2026-12-24T00:00:00Z') })),
    ).toMatchObject({ eligible: false, reason: 'new-account' });
    expect(
      evaluateDigestEligibility(
        input({ cadence: 'monthly', createdAt: new Date('2026-12-01T00:00:00Z') }),
      ),
    ).toMatchObject({ eligible: false, reason: 'new-account' });
  });

  it('excludes nurse profiles while the vertical is disabled', () => {
    const nurseWorker = { ...base.worker!, primaryTrade: 'Nurse' };
    expect(
      evaluateDigestEligibility(input({ worker: nurseWorker })),
    ).toMatchObject({ eligible: false, reason: 'nurse-vertical-off' });
    expect(
      evaluateDigestEligibility(
        input({ worker: nurseWorker, nurseVerticalEnabled: true }),
      ),
    ).toEqual({ eligible: true, includeNudge: true });
  });
});
