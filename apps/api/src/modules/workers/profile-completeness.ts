// ============================================================================
// PROFILE COMPLETENESS
// ----------------------------------------------------------------------------
// Two related measures:
//
// 1. `calculateCompleteness` — the platform's search-ranking score. It is a
//    byte-for-byte copy of the historical WorkersService implementation
//    (including its quirks) and must not change without a search-ranking
//    review. Golden tests pin it.
//
// 2. `buildNudgeReport` — the email/dashboard "profile strength" measure. It
//    deliberately EXCLUDES work authorization (GDPR Art. 9) and profile
//    visibility (a privacy choice, not a quality gap), renormalises the
//    remaining 94 points to 100, and lists only non-sensitive gaps.
//
// Never name work authorization, immigration status or profile visibility in
// a nudge. The platform score can keep rewarding them; the nudge cannot.
// ============================================================================

export interface CompletenessInput {
  yearsOfExperience?: number | null;
  primaryTrade?: string | null;
  availability?: string | null;
  headline?: string | null;
  desiredSalaryMin?: number | null;
  desiredSalaryMax?: number | null;
  specializations?: readonly unknown[] | null;
  skills?: readonly unknown[] | null;
  certifications?: readonly unknown[] | null;
  languages?: readonly unknown[] | null;
  education?: readonly unknown[] | null;
  projectExperiences?: readonly unknown[] | null;
  employmentTypes?: readonly unknown[] | null;
  workSchedulePrefs?: readonly unknown[] | null;
  industryPrefs?: readonly unknown[] | null;
  careerPriorities?: readonly unknown[] | null;
  hasDrivingLicense?: boolean | null;
  travelDistanceKm?: number | null;
  workAuthorization?: string | null;
  summary?: string | null;
  noticePeriodDays?: number | null;
  profileVisibility?: string | null;
}

export interface CompletenessGap {
  code: string;
  /** Points still available for this item. */
  points: number;
  /** Current count, when the item is a countable collection. */
  current?: number;
  /** Target count, when the item is a countable collection. */
  target?: number;
}

export interface NudgeReport {
  score: number;
  complete: boolean;
  gaps: CompletenessGap[];
}

/** Maximum points in the nudge measure (100 minus 3 for work auth and 3 for visibility). */
export const NUDGE_MAX_POINTS = 94;

function arrayLength(value: readonly unknown[] | null | undefined): number {
  return Array.isArray(value) ? value.length : 0;
}

/**
 * Platform completeness score (0–100), used by search ranking.
 * This is intentionally identical to the historical implementation — including
 * treating a default `NOT_AVAILABLE` availability and a null notice period as
 * present. Do not "fix" it here without a ranking review.
 */
export function calculateCompleteness(data: CompletenessInput): number {
  let score = 0;

  // Basic info (15 points)
  if (data.yearsOfExperience) score += 3;
  if (data.primaryTrade) score += 3;
  if (data.availability) score += 3;
  if (data.headline) score += 3;
  if (data.desiredSalaryMin && data.desiredSalaryMax) score += 3;

  // Specializations (5 points)
  if (data.specializations?.length) score += 5;

  // Skills (15 points)
  const skillCount = data.skills?.length || 0;
  if (skillCount >= 5) score += 15;
  else if (skillCount >= 3) score += 10;
  else if (skillCount >= 1) score += 5;

  // Certifications (15 points)
  const certCount = data.certifications?.length || 0;
  if (certCount >= 2) score += 15;
  else if (certCount >= 1) score += 8;

  // Languages (5 points)
  if (data.languages?.length) score += 5;

  // Education (5 points)
  if (data.education?.length) score += 5;

  // Project experience (10 points)
  if (data.projectExperiences?.length) score += 10;

  // Preferences (15 points)
  if (data.employmentTypes?.length) score += 4;
  if (data.workSchedulePrefs?.length) score += 4;
  if (data.industryPrefs?.length) score += 4;
  if (data.careerPriorities?.length) score += 3;

  // Mobility & authorization (10 points)
  if (data.hasDrivingLicense) score += 3;
  if (data.travelDistanceKm) score += 2;
  if (data.workAuthorization) score += 3;
  if (data.summary) score += 2;

  // Settings (5 points)
  if (data.noticePeriodDays !== undefined) score += 2;
  if (data.profileVisibility) score += 3;

  return Math.min(score, 100);
}

/**
 * Nudge score (0–100) for the worker dashboard and the opt-in email tip.
 * Excludes work authorization and profile visibility; only non-sensitive gaps
 * are returned.
 */
export function buildNudgeReport(data: CompletenessInput): NudgeReport {
  let awarded = 0;
  const gaps: CompletenessGap[] = [];

  const add = (
    complete: boolean,
    points: number,
    gap: CompletenessGap,
  ): void => {
    if (complete) {
      awarded += points;
    } else {
      gaps.push({ ...gap, points });
    }
  };

  // Basic info (15 points)
  add(!!data.yearsOfExperience, 3, { code: 'years_experience', points: 3 });
  add(!!data.primaryTrade, 3, { code: 'primary_trade', points: 3 });
  // `NOT_AVAILABLE` is the default, not a completed availability preference.
  add(
    !!data.availability && data.availability !== 'NOT_AVAILABLE',
    3,
    { code: 'availability', points: 3 },
  );
  add(!!data.headline, 3, { code: 'headline', points: 3 });
  add(!!(data.desiredSalaryMin && data.desiredSalaryMax), 3, {
    code: 'salary',
    points: 3,
  });

  // Specializations (5 points)
  add(arrayLength(data.specializations) > 0, 5, {
    code: 'specializations',
    points: 5,
  });

  // Skills (15 points)
  const skillCount = arrayLength(data.skills);
  const skillPoints = skillCount >= 5 ? 15 : skillCount >= 3 ? 10 : skillCount >= 1 ? 5 : 0;
  awarded += skillPoints;
  if (skillPoints < 15) {
    gaps.push({
      code: 'skills',
      points: 15 - skillPoints,
      current: skillCount,
      target: 5,
    });
  }

  // Certifications (15 points)
  const certCount = arrayLength(data.certifications);
  const certPoints = certCount >= 2 ? 15 : certCount >= 1 ? 8 : 0;
  awarded += certPoints;
  if (certPoints < 15) {
    gaps.push({
      code: 'certifications',
      points: 15 - certPoints,
      current: certCount,
      target: 2,
    });
  }

  // Languages (5 points)
  add(arrayLength(data.languages) > 0, 5, { code: 'languages', points: 5 });

  // Education (5 points)
  add(arrayLength(data.education) > 0, 5, { code: 'education', points: 5 });

  // Project experience (10 points)
  add(arrayLength(data.projectExperiences) > 0, 10, {
    code: 'projects',
    points: 10,
  });

  // Preferences (15 points)
  add(arrayLength(data.employmentTypes) > 0, 4, {
    code: 'employment_types',
    points: 4,
  });
  add(arrayLength(data.workSchedulePrefs) > 0, 4, {
    code: 'work_schedule',
    points: 4,
  });
  add(arrayLength(data.industryPrefs) > 0, 4, {
    code: 'industry_prefs',
    points: 4,
  });
  add(arrayLength(data.careerPriorities) > 0, 3, {
    code: 'career_priorities',
    points: 3,
  });

  // Mobility (5 points) — work authorization deliberately excluded.
  add(!!data.hasDrivingLicense, 3, { code: 'driving_license', points: 3 });
  add(!!data.travelDistanceKm, 2, { code: 'travel_distance', points: 2 });
  add(!!data.summary, 2, { code: 'summary', points: 2 });

  // Settings (2 points) — profile visibility deliberately excluded.
  add(data.noticePeriodDays != null, 2, { code: 'notice_period', points: 2 });

  const score = Math.max(
    0,
    Math.min(100, Math.round((awarded / NUDGE_MAX_POINTS) * 100)),
  );

  gaps.sort((a, b) => b.points - a.points || a.code.localeCompare(b.code));

  return { score, complete: score >= 90, gaps };
}
