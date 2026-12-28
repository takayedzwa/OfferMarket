// ============================================================================
// AMSTERDAM DATE HELPERS
// ----------------------------------------------------------------------------
// Profile view rows are keyed by the worker's local calendar day, not UTC, so
// a view at 00:30 CET counts for that day. `Intl.DateTimeFormat` with an
// explicit time zone handles DST without a date library. The returned Date is
// a UTC-midnight marker for the local calendar date (Prisma stores it in a
// PostgreSQL DATE column).
// ============================================================================

const TIME_ZONE = 'Europe/Amsterdam';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** UTC-midnight Date representing the Europe/Amsterdam calendar date of `date`. */
export function amsterdamDateOnly(date: Date = new Date()): Date {
  const parts = dateFormatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);

  if (!year || !month || !day) {
    throw new Error('Unable to resolve Europe/Amsterdam calendar date');
  }

  return new Date(Date.UTC(year, month - 1, day));
}

/** UTC-midnight Date `days` calendar days before the local date of `now`. */
export function amsterdamDateOnlyDaysAgo(days: number, now: Date = new Date()): Date {
  const today = amsterdamDateOnly(now);
  const target = new Date(today.getTime() - days * 86_400_000);
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate()));
}

/** YYYY-MM-DD for a UTC-midnight date marker (safe for a `::date` cast). */
export function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}
