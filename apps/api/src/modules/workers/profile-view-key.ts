import { createHmac } from 'node:crypto';

// ============================================================================
// PROFILE VIEW VIEWER KEY
// ----------------------------------------------------------------------------
// The view table stores a pseudonymous viewer key, never a raw employer id.
// The key is a global HMAC of the employer id, so the same employer is
// linkable across workers for counting and abuse detection — but not
// reversible without the pepper. The pepper is an environment secret; in
// production a missing pepper fails fast (the same idiom as JWT_SECRET).
//
// `PROFILE_VIEW_PEPPER` must be a long random value (32+ bytes) and must stay
// stable: rotating it would split the same employer into two viewer keys.
// ============================================================================

const DEV_PEPPER = 'offermarket-dev-profile-view-pepper';

export function profileViewPepper(): string {
  const pepper = process.env.PROFILE_VIEW_PEPPER?.trim();
  if (pepper) return pepper;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('PROFILE_VIEW_PEPPER is required in production');
  }
  return DEV_PEPPER;
}

export function profileViewerKey(employerId: string, pepper: string = profileViewPepper()): string {
  return createHmac('sha256', pepper).update(employerId).digest('hex');
}
