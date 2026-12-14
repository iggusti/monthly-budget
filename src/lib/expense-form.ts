/**
 * Shared date-range, date-label and Rupiah amount formatting helpers used by
 * both `ExpenseSection` and `QuickAddDailyExpense`.
 *
 * Kept free of Svelte imports so it can be unit-tested with Vitest.
 */

import {
  periodDateCeiling,
  periodDateRange,
  periodQuickDates
} from "./period";
import { daysBetween, parseISODate, toISODate } from "./types";

export interface RelativeDateCopy {
  noDate: string;
  today: string;
  yesterday: string;
  daysAgo: (n: number) => string;
}

export interface QuickDateOption {
  value: string;
  relative: string;
  detail: string;
}

/** Format a number/digit string with Indonesian thousands separators for text inputs. */
export function formatAmountInput(value: number | string): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("id-ID") : "";
}

/** Parse a formatted Rupiah text input back into a whole number. */
export function parseAmountInput(value: string): number {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}

/** Format `YYYY-MM-DD` as a readable weekday + date string in `locale`. */
export function formatFullDate(value: string | undefined, locale: string): string {
  const date = parseISODate(value);
  if (!date) return "";
  return date.toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

/** Format `YYYY-MM-DD` as a compact day + month string in `locale`. */
export function shortDate(value: string, locale: string): string {
  const date = parseISODate(value);
  if (!date) return value;
  return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** Human-readable relative label ("Today", "1 day ago", "3 days ago") for a `YYYY-MM-DD`. */
export function relativeDateLabel(
  value: string | undefined,
  locale: string,
  copy: RelativeDateCopy,
  now: Date = new Date()
): string {
  const date = parseISODate(value);
  if (!date) return copy.noDate;
  const diff = daysBetween(date, now);
  if (diff === 0) return copy.today;
  if (diff === 1) return copy.yesterday;
  if (diff > 1) return copy.daysAgo(diff);
  return formatFullDate(value, locale);
}

/** Compute inclusive date bounds and closed state for an expense date editor. */
export function resolvePeriodBounds(
  periodId?: string,
  periodStart?: string,
  periodEnd?: string,
  now: Date = new Date()
): {
  periodRange: { start: string; end: string } | null;
  dateFloor: string;
  dateCeiling: string;
  isPastPeriod: boolean;
} {
  const periodRange =
    periodStart && periodEnd
      ? { start: periodStart, end: periodEnd }
      : periodId
        ? periodDateRange(periodId)
        : null;
  const today = toISODate(now);
  const dateFloor =
    periodRange?.start ??
    toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 3));
  const dateCeiling =
    periodRange && periodId
      ? periodDateCeiling(periodId, now, periodRange)
      : periodId
        ? periodDateCeiling(periodId, now)
        : today;
  const isPastPeriod = periodRange ? periodRange.end < today : false;

  return { periodRange, dateFloor, dateCeiling, isPastPeriod };
}

/** Build the quick-pick date chips for an open period editor. */
export function buildQuickDateOptions(
  periodId: string | undefined,
  periodRange: { start: string; end: string } | null,
  locale: string,
  copy: Omit<RelativeDateCopy, "noDate">,
  now: Date = new Date(),
  fallbackToToday = false
): QuickDateOption[] {
  const values =
    periodRange && periodId
      ? periodQuickDates(periodId, now, 4, periodRange)
      : periodId
        ? periodQuickDates(periodId, now)
        : fallbackToToday
          ? [toISODate(now)]
          : [];

  return values.map((value, offset) => ({
    value,
    relative:
      offset === 0 ? copy.today : offset === 1 ? copy.yesterday : copy.daysAgo(offset),
    detail: formatFullDate(value, locale)
  }));
}
