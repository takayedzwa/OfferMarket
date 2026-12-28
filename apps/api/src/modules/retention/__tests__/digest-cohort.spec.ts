import { digestCohortBucket, isHoldout } from '../digest-cohort';

describe('digest cohort bucketing', () => {
  it('returns a stable bucket in 0..99', () => {
    const first = digestCohortBucket('user-1');
    expect(first).toBe(digestCohortBucket('user-1'));
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThanOrEqual(99);
  });

  it('splits users independently across buckets', () => {
    const buckets = new Set(
      Array.from({ length: 50 }, (_, i) => digestCohortBucket(`user-${i}`)),
    );
    expect(buckets.size).toBeGreaterThan(10);
  });

  it('treats nobody as holdout at 0%', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(isHoldout(`user-${i}`, 0)).toBe(false);
    }
  });

  it('treats everybody as holdout at 100%', () => {
    for (let i = 0; i < 100; i += 1) {
      expect(isHoldout(`user-${i}`, 100)).toBe(true);
    }
  });

  it('treats a stable slice as holdout at 50%', () => {
    const ids = Array.from({ length: 400 }, (_, i) => `user-${i}`);
    const holdout = ids.filter((id) => isHoldout(id, 50));

    // Deterministic, roughly half, and repeat-stable across calls.
    expect(holdout.length).toBeGreaterThan(140);
    expect(holdout.length).toBeLessThan(260);
    expect(ids.filter((id) => isHoldout(id, 50))).toEqual(holdout);
  });

  it('matches the bucket threshold exactly', () => {
    for (let i = 0; i < 50; i += 1) {
      const id = `user-${i}`;
      const bucket = digestCohortBucket(id);
      expect(isHoldout(id, bucket)).toBe(false);
      expect(isHoldout(id, bucket + 1)).toBe(true);
    }
  });

  it('ignores nonsensical percentages', () => {
    expect(isHoldout('user-1', Number.NaN)).toBe(false);
    expect(isHoldout('user-1', -5)).toBe(false);
  });
});
