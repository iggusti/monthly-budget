/**
 * Budget period helpers.
 *
 * A period id (`YYYY-MM`) covers the 25th of the previous month through the
 * 24th of the period month — `2026-10` runs 25 Oct – 24 Nov. The same helpers
 * are used by the dashboard and by the month page, so the cycle is defined once.
 * The dashboard also lists the upcoming period from the 21st (`latestPeriodId`),
 * a few days before its cycle starts.
 */

import { daysBetween, monthsOfYear, parseISODate, toISODate } from "./types";

/** Label of the period's end month, e.g. `2026-10` -> "November 2026". */
export function monthLabel(id: string, locale: string): string {
  // Reflect the END month of the period (2026-10 runs 25 Oct – 24 Nov).
  const [year, month] = id.split("-").map(Number);
  const end = new Date(year, month || 1, 24);
  return `${end.toLocaleString(locale, { month: "long" })} ${end.getFullYear()}`;
}

/** ID of the calendar month after `id` (`YYYY-MM`). */
export function nextMonthId(id: string): string {
  const [year, month] = id.split("-").map(Number);
  if (month >= 12) return `${year + 1}-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * Inclusive dates covered by a period: the 25th of the period's own month
 * through the 24th of the following month, as `YYYY-MM-DD`.
 * `2026-10` runs 25 Oct – 24 Nov, matching the card label.
 */
export function periodDateRange(id: string): { start: string; end: string } {
  return { start: `${id}-25`, end: `${nextMonthId(id)}-24` };
}

/**
 * Inclusive calendar days remaining in a period from `now` through `periodEnd`.
 * Returns 0 once `now` is past `periodEnd`.
 */
export function remainingPeriodDays(
  periodEnd: string | undefined,
  now: Date = new Date()
): number {
  const end = parseISODate(periodEnd);
  if (!end) return 0;
  const diff = daysBetween(now, end);
  return diff < 0 ? 0 : diff + 1;
}

/**
 * Safe daily allowance (`remainingAmount / remainingDays`, rounded down to a
 * whole Rupiah) while the period still has days left, or `null` when closed.
 */
export function dailyAllowance(remainingAmount: number, remainingDays: number): number | null {
  if (remainingDays <= 0) return null;
  if (remainingAmount <= 0) return 0;
  return Math.floor(remainingAmount / remainingDays);
}

/** Latest selectable date: the period end, clamped to today while it is open. */
export function periodDateCeiling(
  id: string,
  now: Date = new Date(),
  range: { start: string; end: string } = periodDateRange(id)
): string {
  const { start, end } = range;
  const today = toISODate(now);
  if (end < today) return end;
  if (today < start) return start;
  return today;
}

/**
 * Quick-pick dates for an active period, newest first. Never reaches before
 * the period's start: on the start day only that day, next day two, etc.,
 * capped at four.
 */
export function periodQuickDates(
  id: string,
  now: Date = new Date(),
  limit = 4,
  range: { start: string; end: string } = periodDateRange(id)
): string[] {
  const { start } = range;
  const ceiling = periodDateCeiling(id, now, range);
  const [year, month, day] = ceiling.split("-").map(Number);
  const dates: string[] = [];
  for (let offset = 0; offset < limit; offset += 1) {
    const value = toISODate(new Date(year, month - 1, day - offset));
    if (value < start) break;
    dates.push(value);
  }
  return dates;
}

/** True when an ISO date sits inside the inclusive bounds. */
export function isDateWithin(value: string, min: string, max: string): boolean {
  return value >= min && value <= max;
}

/** Day a period starts — the 25th → 24th cycle. */
export const PERIOD_START_DAY = 25;

/**
 * Day the upcoming period's card appears on the dashboard. Deliberately a few
 * days before `PERIOD_START_DAY` so the next period can be prepared early;
 * the cycle dates themselves stay 25th → 24th.
 */
export const PERIOD_CARD_DAY = 21;

/** Period id (`YYYY-MM`) for the cycle day `startDay` on or before `now`. */
function periodIdFromDay(now: Date, startDay: number): string {
  const year = now.getFullYear();
  const month = now.getMonth() + 1; // 1-based
  const day = now.getDate();
  const startMonth = day >= startDay ? month : month - 1;
  const [targetYear, targetMonth] = startMonth <= 0 ? [year - 1, 12] : [year, startMonth];
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
}

/**
 * The budget period that contains `now` — the *active* period.
 *
 * If today is the 25th or later we are already in this calendar month's
 * period; otherwise we are still in the previous month's.
 */
export function currentPeriodId(now: Date = new Date()): string {
  return periodIdFromDay(now, PERIOD_START_DAY);
}

/**
 * The newest period the dashboard should list.
 *
 * Rolls over on the 21st (`PERIOD_CARD_DAY`) so the next period's card shows
 * before its 25th start. The active period still switches on the 25th, so
 * between the 21st and the 24th the new card is listed but not yet "active".
 */
export function latestPeriodId(now: Date = new Date()): string {
  return periodIdFromDay(now, PERIOD_CARD_DAY);
}

/**
 * True when `id` is the upcoming period: the one the dashboard lists from the
 * 21st, before it becomes the active period on the 25th.
 */
export function isUpcomingPeriod(id: string, now: Date = new Date()): boolean {
  return id === latestPeriodId(now) && id !== currentPeriodId(now);
}

/**
 * True when `id` is a future period the dashboard has not listed yet —
 * `latestPeriodId` is the newest one on the board. The month page rejects
 * hand-typed ids like this so a guessed URL cannot open a blank budget.
 */
export function isFuturePeriodId(id: string, now: Date = new Date()): boolean {
  return id > latestPeriodId(now);
}

/**
 * True when `id`'s cycle has already ended (it is older than the active
 * period). Such a period has a page only when it was actually created: the
 * dashboard's empty "new" card points at the active/upcoming period, so a past
 * month is either stored data or not a page at all.
 */
export function isPastPeriodId(id: string, now: Date = new Date()): boolean {
  return id < currentPeriodId(now);
}

/**
 * Past periods default to locked. `locked: false` is an explicit unlock and
 * keeps the period open; `locked: true` locks one early.
 */
export function isPeriodLocked(
  id: string,
  locked: boolean | undefined,
  now: Date = new Date()
): boolean {
  return locked === true || (locked !== false && isPastPeriodId(id, now));
}

/** Daily expenses stay read-only until their upcoming period becomes active. */
export function canEditDailyExpenses(id: string, now: Date = new Date()): boolean {
  return !isUpcomingPeriod(id, now);
}

/**
 * Wife's fixed expenses can only be marked paid from the 1st of the period's
 * ending month. `2026-10` (25 Oct – 24 Nov) unlocks on 1 Nov 2026.
 */
export function canMarkWifeFixedPaid(id: string, now: Date = new Date()): boolean {
  return toISODate(now) >= `${nextMonthId(id)}-01`;
}

/** ID of the calendar month before `id` (`YYYY-MM`). */
export function previousMonthId(id: string): string {
  const [year, month] = id.split("-").map(Number);
  if (month <= 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

/**
 * All period ids from the start of the earliest relevant year up to `end`,
 * oldest first. Falls back to `thisYear` when no budgets exist yet.
 */
export function allMonthsTo(end: string, thisYear: number): string[] {
  const endYear = Number(end.slice(0, 4));
  const startYear = Math.min(thisYear, endYear);
  const result: string[] = [];
  for (let year = startYear; year <= endYear; year++) {
    for (const id of monthsOfYear(year)) {
      if (id <= end) result.push(id);
    }
  }
  return result;
}

/**
 * Every period id the dashboard lists for `now`, oldest first: from the start
 * of the active period's year (or `now`'s year) through `latestPeriodId`.
 * Using the active period's year keeps the still-active December period listed
 * between Jan 21 and Jan 24 when `latestPeriodId` already rolled to `YYYY-01`.
 */
export function listedPeriodIds(now: Date = new Date()): string[] {
  const activeYear = Number(currentPeriodId(now).slice(0, 4));
  return allMonthsTo(latestPeriodId(now), Math.min(now.getFullYear(), activeYear));
}
