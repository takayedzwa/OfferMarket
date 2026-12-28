import { amsterdamDateOnly, amsterdamDateOnlyDaysAgo } from '../zoned-date';

describe('zoned-date', () => {
  it('uses the Amsterdam calendar date, not the UTC date', () => {
    // 00:30 UTC on 28 Dec is 01:30 CET on 28 Dec.
    expect(amsterdamDateOnly(new Date('2026-12-28T00:30:00Z')).toISOString()).toBe(
      '2026-12-28T00:00:00.000Z',
    );
    // 23:30 UTC on 27 Dec is 00:30 CET on 28 Dec.
    expect(amsterdamDateOnly(new Date('2026-12-27T23:30:00Z')).toISOString()).toBe(
      '2026-12-28T00:00:00.000Z',
    );
  });

  it('handles the spring DST transition', () => {
    // 2026-03-29 is the EU spring-forward date (last Sunday of March).
    expect(amsterdamDateOnly(new Date('2026-03-29T00:30:00Z')).toISOString()).toBe(
      '2026-03-29T00:00:00.000Z',
    );
    expect(amsterdamDateOnly(new Date('2026-03-29T01:30:00Z')).toISOString()).toBe(
      '2026-03-29T00:00:00.000Z',
    );
  });

  it('subtracts calendar days from the local date', () => {
    const now = new Date('2026-12-28T12:00:00Z');
    expect(amsterdamDateOnlyDaysAgo(6, now).toISOString()).toBe('2026-12-22T00:00:00.000Z');
  });
});
