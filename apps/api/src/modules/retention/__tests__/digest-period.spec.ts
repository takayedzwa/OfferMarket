import {
  isoWeekKey,
  resolveMonthlyPeriod,
  resolveWeeklyPeriod,
} from '../digest-period';

describe('digest-period', () => {
  describe('isoWeekKey', () => {
    it('handles the ISO week-year boundary', () => {
      expect(isoWeekKey(2025, 12, 29)).toBe('2026-W01');
    });
  });

  describe('resolveWeeklyPeriod', () => {
    it('returns the previous Monday–Sunday in Europe/Amsterdam', () => {
      // Monday 28 Dec 2026, 09:00 CET.
      const period = resolveWeeklyPeriod(new Date('2026-12-28T08:00:00Z'));

      expect(period.digestType).toBe('weekly');
      expect(period.periodKey).toBe('2026-W52');
      expect(period.periodStart.toISOString()).toBe('2026-12-20T23:00:00.000Z');
      expect(period.periodEnd.toISOString()).toBe('2026-12-27T22:59:59.999Z');
      expect(period.startDate.toISOString()).toBe('2026-12-21T00:00:00.000Z');
      expect(period.endDate.toISOString()).toBe('2026-12-27T00:00:00.000Z');
    });

    it('handles the spring DST transition inside the week', () => {
      // Monday 30 Mar 2026, 09:00 CEST; previous week 23–29 Mar.
      const period = resolveWeeklyPeriod(new Date('2026-03-30T07:00:00Z'));

      // Start is still CET (+01), end is CEST (+02).
      expect(period.periodStart.toISOString()).toBe('2026-03-22T23:00:00.000Z');
      expect(period.periodEnd.toISOString()).toBe('2026-03-29T21:59:59.999Z');
    });
  });

  describe('resolveMonthlyPeriod', () => {
    it('returns the previous calendar month', () => {
      // 1 Jan 2027, 09:00 CET.
      const period = resolveMonthlyPeriod(new Date('2027-01-01T08:00:00Z'));

      expect(period.digestType).toBe('monthly');
      expect(period.periodKey).toBe('2026-12');
      expect(period.periodStart.toISOString()).toBe('2026-11-30T23:00:00.000Z');
      expect(period.periodEnd.toISOString()).toBe('2026-12-31T22:59:59.999Z');
      expect(period.startDate.toISOString()).toBe('2026-12-01T00:00:00.000Z');
      expect(period.endDate.toISOString()).toBe('2026-12-31T00:00:00.000Z');
    });

    it('handles the autumn DST transition inside the month', () => {
      // 1 Nov 2026, 09:00 CET; previous month October (CEST → CET).
      const period = resolveMonthlyPeriod(new Date('2026-11-01T08:00:00Z'));

      expect(period.periodStart.toISOString()).toBe('2026-09-30T22:00:00.000Z');
      expect(period.periodEnd.toISOString()).toBe('2026-10-31T22:59:59.999Z');
    });
  });
});
