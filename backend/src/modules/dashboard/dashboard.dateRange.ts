import { AppError } from '../../errors/AppError.js';
import type { DashboardDatePreset, ResolvedDhakaDateRange } from './dashboard.types.js';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatUtcSqlDatetime(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(
    date.getUTCHours(),
  )}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`;
}

export function getDhakaCalendarParts(now = new Date()): {
  year: number;
  month: number;
  day: number;
  dayOfWeek: number;
} {
  const shifted = new Date(now.getTime() + DHAKA_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    dayOfWeek: shifted.getUTCDay(), // 0 = Sun ... 6 = Sat
  };
}

function dhakaDateString(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function dhakaMidnightToUtcMs(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day, 0, 0, 0, 0) - DHAKA_OFFSET_MS;
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) {
    throw new AppError('Invalid date format. Expected YYYY-MM-DD.', 422, 'INVALID_DATE_RANGE');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new AppError('Calendar date does not exist.', 422, 'INVALID_DATE_RANGE');
  }
  return { year, month, day };
}

function addDaysYmd(ymd: { year: number; month: number; day: number }, deltaDays: number) {
  const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

const PRESET_LABELS: Record<DashboardDatePreset, { en: string; bn: string }> = {
  today: { en: 'Today (Asia/Dhaka)', bn: 'আজ (ঢাকা সময়)' },
  yesterday: { en: 'Yesterday', bn: 'গতকাল' },
  last_7_days: { en: 'Last 7 Days', bn: 'গত ৭ দিন' },
  last_30_days: { en: 'Last 30 Days', bn: 'গত ৩০ দিন' },
  this_week: { en: 'This Week', bn: 'চলতি সপ্তাহ' },
  this_month: { en: 'This Month', bn: 'চলতি মাস' },
  previous_month: { en: 'Previous Month', bn: 'গত মাস' },
  this_year: { en: 'This Year', bn: 'চলতি বছর' },
  custom: { en: 'Custom Date Range', bn: 'কাস্টম তারিখ সীমা' },
};

export function resolveDhakaDateRange(params: {
  preset?: DashboardDatePreset;
  from?: string;
  to?: string;
  now?: Date;
}): ResolvedDhakaDateRange {
  const now = params.now ?? new Date();
  const preset: DashboardDatePreset = params.preset ?? 'last_30_days';
  const today = getDhakaCalendarParts(now);

  let startYmd: { year: number; month: number; day: number };
  let endYmd: { year: number; month: number; day: number };

  if (preset === 'custom') {
    if (!params.from || !params.to) {
      throw new AppError(
        'Both start (from) and end (to) dates are required for custom date ranges.',
        422,
        'INVALID_DATE_RANGE',
      );
    }
    startYmd = parseYmd(params.from);
    endYmd = parseYmd(params.to);
  } else if (preset === 'today') {
    startYmd = today;
    endYmd = today;
  } else if (preset === 'yesterday') {
    const y = addDaysYmd(today, -1);
    startYmd = y;
    endYmd = y;
  } else if (preset === 'last_7_days') {
    startYmd = addDaysYmd(today, -6);
    endYmd = today;
  } else if (preset === 'last_30_days') {
    startYmd = addDaysYmd(today, -29);
    endYmd = today;
  } else if (preset === 'this_week') {
    // Bangladesh business week starts Saturday (6) or Sunday (0); using Saturday start (dayOfWeek === 6 ? 0 : dayOfWeek + 1)
    const daysSinceSaturday = (today.dayOfWeek + 1) % 7;
    startYmd = addDaysYmd(today, -daysSinceSaturday);
    endYmd = today;
  } else if (preset === 'this_month') {
    startYmd = { year: today.year, month: today.month, day: 1 };
    endYmd = today;
  } else if (preset === 'previous_month') {
    const prevMonthYear = today.month === 1 ? today.year - 1 : today.year;
    const prevMonth = today.month === 1 ? 12 : today.month - 1;
    const lastDay = new Date(Date.UTC(today.year, today.month - 1, 0)).getUTCDate();
    startYmd = { year: prevMonthYear, month: prevMonth, day: 1 };
    endYmd = { year: prevMonthYear, month: prevMonth, day: lastDay };
  } else {
    // this_year
    startYmd = { year: today.year, month: 1, day: 1 };
    endYmd = today;
  }

  const startUtcMs = dhakaMidnightToUtcMs(startYmd.year, startYmd.month, startYmd.day);
  const endNextDay = addDaysYmd(endYmd, 1);
  const endExclusiveUtcMs = dhakaMidnightToUtcMs(endNextDay.year, endNextDay.month, endNextDay.day);

  if (endExclusiveUtcMs <= startUtcMs) {
    throw new AppError('Start date cannot be after end date.', 422, 'INVALID_DATE_RANGE');
  }

  const daySpan = Math.round((endExclusiveUtcMs - startUtcMs) / DAY_MS);
  if (daySpan > MAX_RANGE_DAYS) {
    throw new AppError(
      `Date range cannot exceed ${MAX_RANGE_DAYS} days to protect database query performance.`,
      422,
      'DATE_RANGE_TOO_LARGE',
    );
  }

  const endInclusiveUtcMs = endExclusiveUtcMs - 1000;
  const prevEndInclusiveUtcMs = startUtcMs - 1000;
  const prevStartUtcMs = startUtcMs - daySpan * DAY_MS;

  return {
    preset,
    startDateDhaka: dhakaDateString(startYmd.year, startYmd.month, startYmd.day),
    endDateDhaka: dhakaDateString(endYmd.year, endYmd.month, endYmd.day),
    startUtcSql: formatUtcSqlDatetime(new Date(startUtcMs)),
    endUtcSql: formatUtcSqlDatetime(new Date(endInclusiveUtcMs)),
    prevStartUtcSql: formatUtcSqlDatetime(new Date(prevStartUtcMs)),
    prevEndUtcSql: formatUtcSqlDatetime(new Date(prevEndInclusiveUtcMs)),
    daySpan,
    labelEn: PRESET_LABELS[preset].en,
    labelBn: PRESET_LABELS[preset].bn,
  };
}

export function computeComparisonPercent(current: number, previous: number | null): number | null {
  if (previous === null || !Number.isFinite(previous) || previous <= 0) {
    return null;
  }
  const delta = ((current - previous) / previous) * 100;
  return Number(delta.toFixed(1));
}
