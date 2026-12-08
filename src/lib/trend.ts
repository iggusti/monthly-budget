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
