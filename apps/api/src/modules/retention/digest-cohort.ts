import { createHash } from 'node:crypto';

// ============================================================================
// DIGEST HOLDOUT COHORT
// ----------------------------------------------------------------------------
// Deterministic 0–99 bucket from the user id, so a worker stays in the same
// holdout/treated group across periods without storing an assignment. The
// bucket is the first two bytes of SHA-256 modulo 100.
// ============================================================================

export function digestCohortBucket(userId: string): number {
  const hash = createHash('sha256').update(userId).digest();
  return ((hash[0] << 8) | hash[1]) % 100;
}

export function isHoldout(userId: string, holdoutPct: number): boolean {
  if (!Number.isFinite(holdoutPct) || holdoutPct <= 0) return false;
  if (holdoutPct >= 100) return true;
  return digestCohortBucket(userId) < holdoutPct;
}
