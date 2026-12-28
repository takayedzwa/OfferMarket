// ============================================================================
// DIGEST ELIGIBILITY (pure)
// ----------------------------------------------------------------------------
// One place for the "should this worker receive this period's digest?" rules.
// The service supplies the DB facts; this function is deterministic and easy
// to table-test.
// ============================================================================

export type DigestCadence = 'weekly' | 'monthly';
export type DigestFrequencyValue = 'AUTO' | 'WEEKLY' | 'MONTHLY' | 'OFF';

export interface DigestEligibilityInput {
  cadence: DigestCadence;
  digestFrequency: DigestFrequencyValue;
  status: string;
  emailVerified: boolean;
  deletedAt: Date | null;
  processingRestricted: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  worker: {
    id: string;
    profileVisibility: string;
    primaryTrade: string | null;
    deletedAt: Date | null;
  } | null;
  /** Latest EMAIL_NOTIFICATIONS consent status (null = no row, opt-out default). */
  notificationConsent: 'GIVEN' | 'WITHDRAWN' | 'REVOKED' | 'EXPIRED' | null;
  /** Latest RETENTION_DIGEST status is GIVEN. */
  nudgeConsentGiven: boolean;
  /** At least one profile view or submitted offer in the period. */
  hasActivity: boolean;
  /** A weekly digest was enqueued for this user in the last 30 days. */
  weeklySentWithin30Days: boolean;
  now: Date;
  nurseVerticalEnabled: boolean;
}

export interface DigestEligibilityResult {
  eligible: boolean;
  reason?: string;
  includeNudge: boolean;
}

const DORMANT_DAYS = 60;
const WEEKLY_MIN_ACCOUNT_AGE_DAYS = 7;
const MONTHLY_MIN_ACCOUNT_AGE_DAYS = 30;
const DAY_MS = 86_400_000;

export function evaluateDigestEligibility(
  input: DigestEligibilityInput,
): DigestEligibilityResult {
  const ineligible = (reason: string): DigestEligibilityResult => ({
    eligible: false,
    reason,
    includeNudge: false,
  });

  if (input.status !== 'ACTIVE') return ineligible('not-active');
  if (!input.emailVerified) return ineligible('email-unverified');
  if (input.deletedAt) return ineligible('deleted');
  if (input.processingRestricted) return ineligible('processing-restricted');
  if (!input.worker || input.worker.deletedAt) return ineligible('no-worker');
  if (input.worker.profileVisibility === 'HIDDEN') return ineligible('hidden');
  if (!input.nurseVerticalEnabled && input.worker.primaryTrade === 'Nurse') {
    return ineligible('nurse-vertical-off');
  }
  if (input.digestFrequency === 'OFF') return ineligible('opted-out');

  if (input.cadence === 'weekly') {
    if (input.digestFrequency !== 'WEEKLY' && input.digestFrequency !== 'AUTO') {
      return ineligible('cadence-monthly');
    }
  } else if (input.digestFrequency !== 'MONTHLY' && input.digestFrequency !== 'AUTO') {
    return ineligible('cadence-weekly');
  }

  if (!input.lastLoginAt || input.lastLoginAt.getTime() < input.now.getTime() - DORMANT_DAYS * DAY_MS) {
    return ineligible('dormant');
  }

  const minAgeDays =
    input.cadence === 'weekly' ? WEEKLY_MIN_ACCOUNT_AGE_DAYS : MONTHLY_MIN_ACCOUNT_AGE_DAYS;
  if (input.createdAt.getTime() > input.now.getTime() - minAgeDays * DAY_MS) {
    return ineligible('new-account');
  }

  if (
    input.notificationConsent === 'WITHDRAWN' ||
    input.notificationConsent === 'REVOKED'
  ) {
    return ineligible('email-consent');
  }

  // No weekly "0 views" email; quiet users get the monthly summary.
  if (input.cadence === 'weekly' && !input.hasActivity) {
    return ineligible('no-activity');
  }

  // One lifecycle email per month: skip the monthly run if a weekly digest
  // already went out in the last 30 days.
  if (input.cadence === 'monthly' && input.weeklySentWithin30Days) {
    return ineligible('monthly-after-weekly');
  }

  return {
    eligible: true,
    includeNudge: input.nudgeConsentGiven,
  };
}
