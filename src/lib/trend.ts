/**
 * Multi-month trend helpers for the dashboard overview.
 *
 * Pure and browser-agnostic so it can be unit-tested with Vitest.
 */

import { computeTotals, totalExpenses, type MonthBudget } from "./types";

export interface TrendPoint {
  id: string;
  totalIncome: number;
  fixedTotal: number;
  salaryTotal: number;
  savingsTotal: number;
  totalExpense: number;
}

export type TrendChartMode = "bar" | "line";
export type LineLabelPlacement = "above" | "below" | "above-high";

export interface TrendLinePoint extends TrendPoint {
  xPct: number;
  incomePct: number;
  expensePct: number;
  incomePlacement: LineLabelPlacement;
  expensePlacement: LineLabelPlacement;
}

export const TREND_MODE_STORAGE_KEY = "fhb-trend-mode";

const DEFAULT_LINE_LABEL_GAP = 24;
const LOW_POINT_THRESHOLD = 22;

function defaultStorage(): Storage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function resolveLabelPlacements(
  incomePct: number,
  expensePct: number
): { income: LineLabelPlacement; expense: LineLabelPlacement } {
  const gap = Math.abs(incomePct - expensePct);
  if (gap >= DEFAULT_LINE_LABEL_GAP) {
    return { income: "above", expense: "above" };
  }
  if (incomePct >= expensePct) {
    return expensePct >= LOW_POINT_THRESHOLD
      ? { income: "above", expense: "below" }
      : { income: "above-high", expense: "above" };
  }
  return incomePct >= LOW_POINT_THRESHOLD
    ? { income: "below", expense: "above" }
    : { income: "above", expense: "above-high" };
}

/** Read the user's saved trend chart display mode, defaulting to `"bar"`. */
export function readTrendMode(
  storage: Pick<Storage, "getItem"> | null = defaultStorage()
): TrendChartMode {
  if (!storage) return "bar";
  try {
    return storage.getItem(TREND_MODE_STORAGE_KEY) === "line" ? "line" : "bar";
  } catch {
    return "bar";
  }
}

/** Persist the selected trend chart display mode to local storage. */
export function saveTrendMode(
  mode: TrendChartMode,
  storage: Pick<Storage, "setItem"> | null = defaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(TREND_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors (e.g. private mode or quota limits).
  }
}

/** Compute normalized line-chart coordinates and non-overlapping label positions. */
export function computeLinePoints(
  series: readonly TrendPoint[],
  maxTotal: number
): TrendLinePoint[] {
  const count = series.length;
  if (!count) return [];
  const scale = maxTotal > 0 ? maxTotal : 1;

  return series.map((point, index) => {
    const xPct = ((index + 0.5) / count) * 100;
    const incomePct = clampPct((point.totalIncome / scale) * 100);
    const expensePct = clampPct((point.totalExpense / scale) * 100);
    const placements = resolveLabelPlacements(incomePct, expensePct);
    return {
      ...point,
      xPct,
      incomePct,
      expensePct,
      incomePlacement: placements.income,
      expensePlacement: placements.expense
    };
  });
}

/** Format SVG `polyline` points in a 0..100 viewBox (`y = 0` at top). */
export function linePolylinePoints(
  points: readonly TrendLinePoint[],
  seriesKey: "income" | "expense"
): string {
  return points
    .map((point) => {
      const yPct = 100 - (seriesKey === "income" ? point.incomePct : point.expensePct);
      return `${point.xPct.toFixed(3)},${yPct.toFixed(3)}`;
    })
    .join(" ");
}

/** Format a closed SVG area `path` below the polyline down to `y = 100`. */
export function lineAreaPath(
  points: readonly TrendLinePoint[],
  seriesKey: "income" | "expense"
): string {
  if (!points.length) return "";
  const coords = points.map((point) => {
    const yPct = 100 - (seriesKey === "income" ? point.incomePct : point.expensePct);
    return `${point.xPct.toFixed(3)},${yPct.toFixed(3)}`;
  });
  const firstX = points[0].xPct.toFixed(3);
  const lastX = points[points.length - 1].xPct.toFixed(3);
  return `M ${firstX},100 L ${coords.join(" L ")} L ${lastX},100 Z`;
}

/**
 * Build a chronological (oldest -> newest) trend series from the most recent
 * `limit` stored budgets.
 */
export function buildTrendSeries(budgets: readonly MonthBudget[], limit = 6): TrendPoint[] {
  if (limit <= 0) return [];
  const recent = [...budgets]
    .sort((a, b) => b.id.localeCompare(a.id))
    .slice(0, limit)
    .reverse();

  return recent.map((budget) => {
    const totals = computeTotals(budget);
    return {
      id: budget.id,
      totalIncome: totals.totalIncome,
      fixedTotal: totals.totalFixedExpenses,
      salaryTotal: totals.husbandDailyFromSalaryTotal + totals.wifeDailyFromSalaryTotal,
      savingsTotal: totals.husbandDailyFromSavingsTotal + totals.wifeDailyFromSavingsTotal,
      totalExpense: totalExpenses(totals)
    };
  });
}
