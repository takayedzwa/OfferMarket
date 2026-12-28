// ============================================================================
// DIGEST PERIODS
// ----------------------------------------------------------------------------
// The digest runs in Europe/Amsterdam and covers the PREVIOUS full calendar
// week (Monday 00:00 → Sunday 23:59:59.999) or the PREVIOUS calendar month.
// Period keys are stable so a retry or a second instance cannot enqueue a
// different period:
//   weekly  → ISO week of the period's Monday, e.g. "2026-W52"
//   monthly → "2026-11"
//
// `startDate`/`endDate` are UTC-midnight markers for ProfileViewDaily's DATE
// column; `periodStart`/`periodEnd` are real instants for Offer.submittedAt and
// the email period label. The UTC conversion is DST-aware (see zonedTimeToUtc).
// ============================================================================

export type DigestCadence = 'weekly' | 'monthly';

export interface DigestPeriod {
  digestType: DigestCadence;
  periodKey: string;
  /** Instant of the local period start (00:00:00.000). */
  periodStart: Date;
  /** Instant of the local period end (23:59:59.999). */
  periodEnd: Date;
  /** UTC-midnight marker for the first local calendar date (ProfileViewDaily). */
  startDate: Date;
  /** UTC-midnight marker for the last local calendar date (ProfileViewDaily). */
  endDate: Date;
}

const TIME_ZONE = 'Europe/Amsterdam';

const partsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function localParts(date: Date): LocalParts {
  const parts = partsFormatter.formatToParts(date);
  const read = (type: string): number =>
    Number(parts.find((p) => p.type === type)?.value ?? Number.NaN);

  const result: LocalParts = {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
    second: read('second'),
  };

  if (Object.values(result).some((v) => Number.isNaN(v))) {
    throw new Error('Unable to resolve Europe/Amsterdam time parts');
  }
  return result;
}

/** Offset (ms) of the local zone at the given instant: local wall clock − UTC. */
function zoneOffsetMs(date: Date): number {
  // Resolve the offset at the whole second so a `.999` instant does not lose
  // its milliseconds in `Intl`'s second-granularity parts.
  const wholeSecond = new Date(Math.floor(date.getTime() / 1000) * 1000);
  const p = localParts(wholeSecond);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - wholeSecond.getTime();
}

/**
 * Convert a local wall-clock time in Europe/Amsterdam to a UTC instant.
 * The two-pass offset correction handles both DST transitions.
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const firstOffset = zoneOffsetMs(new Date(guess));
  let instant = guess - firstOffset;
  const secondOffset = zoneOffsetMs(new Date(instant));
  if (secondOffset !== firstOffset) {
    instant = guess - secondOffset;
  }
  return new Date(instant);
}

function marker(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

/** ISO-8601 week key for a local calendar date. */
export function isoWeekKey(year: number, month: number, day: number): string {
  const date = marker(year, month, day);
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Previous full ISO week (Monday–Sunday) relative to `now`. */
export function resolveWeeklyPeriod(now: Date = new Date()): DigestPeriod {
  const local = localParts(now);
  const today = marker(local.year, local.month, local.day);
  const weekday = today.getUTCDay() || 7; // Mon=1 ... Sun=7
  const daysSinceMonday = weekday - 1;
  const currentMonday = new Date(today.getTime() - daysSinceMonday * 86_400_000);
  const start = new Date(currentMonday.getTime() - 7 * 86_400_000);
  const end = new Date(start.getTime() + 6 * 86_400_000);

  const sy = start.getUTCFullYear();
  const sm = start.getUTCMonth() + 1;
  const sd = start.getUTCDate();
  const ey = end.getUTCFullYear();
  const em = end.getUTCMonth() + 1;
  const ed = end.getUTCDate();

  return {
    digestType: 'weekly',
    periodKey: isoWeekKey(sy, sm, sd),
    periodStart: zonedTimeToUtc(sy, sm, sd, 0, 0, 0, 0),
    periodEnd: zonedTimeToUtc(ey, em, ed, 23, 59, 59, 999),
    startDate: marker(sy, sm, sd),
    endDate: marker(ey, em, ed),
  };
}

/** Previous full calendar month relative to `now`. */
export function resolveMonthlyPeriod(now: Date = new Date()): DigestPeriod {
  const local = localParts(now);
  let year = local.year;
  let month = local.month - 1;
  if (month === 0) {
    month = 12;
    year -= 1;
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return {
    digestType: 'monthly',
    periodKey: `${year}-${String(month).padStart(2, '0')}`,
    periodStart: zonedTimeToUtc(year, month, 1, 0, 0, 0, 0),
    periodEnd: zonedTimeToUtc(year, month, daysInMonth, 23, 59, 59, 999),
    startDate: marker(year, month, 1),
    endDate: marker(year, month, daysInMonth),
  };
}
