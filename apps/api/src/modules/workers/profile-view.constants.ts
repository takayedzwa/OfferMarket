/**
 * Minimum number of distinct employers before a worker sees (or exports) an
 * exact profile-view count. Below this, the dashboard/email says "a few
 * employers"; SELECTED_COMPANIES profiles never expose a count.
 *
 * Shared by WorkerStatsService (dashboard/email) and PrivacyService (DSAR)
 * so the export cannot bypass the k-anonymity rule.
 */
export const PROFILE_VIEW_K_ANONYMITY_THRESHOLD = 5;
