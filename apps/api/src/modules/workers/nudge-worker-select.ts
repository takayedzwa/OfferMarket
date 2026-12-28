/**
 * Minimal Worker projection for the nudge/completion measure.
 *
 * The digest and dashboard only need counts and a small set of non-sensitive
 * scalars. Deliberately excludes work authorization, immigration consent,
 * postal code and all other relation PII so special-category data is never
 * loaded into memory on this path (GDPR Art. 5(1)(c), Art. 9).
 */
export const NUDGE_WORKER_SELECT = {
  id: true,
  userId: true,
  deletedAt: true,
  profileVisibility: true,
  yearsOfExperience: true,
  primaryTrade: true,
  availability: true,
  headline: true,
  desiredSalaryMin: true,
  desiredSalaryMax: true,
  specializations: true,
  hasDrivingLicense: true,
  travelDistanceKm: true,
  summary: true,
  noticePeriodDays: true,
  employmentTypes: true,
  workSchedulePrefs: true,
  industryPrefs: true,
  careerPriorities: true,
  skills: { select: { id: true } },
  certifications: { select: { id: true } },
  languages: { select: { id: true } },
  education: { select: { id: true } },
  projectExperiences: { select: { id: true } },
};
