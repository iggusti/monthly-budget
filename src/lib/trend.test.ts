import { describe, expect, it } from "vitest";
import { buildTrendSeries } from "./trend";
import { createEmptyBudget, type MonthBudget } from "./types";

function makeBudget(id: string, income: number, fixed: number, salary: number, savings: number): MonthBudget {
  const b = createEmptyBudget(id);
  b.husbandIncome = income;
  b.husbandFixed = fixed ? [{ id: `${id}-f`, name: "Rent", amount: fixed }] : [];
  b.husbandDailyFromSalary = salary
    ? [{ id: `${id}-s`, name: "Food", amount: salary, method: "QRIS" }]
    : [];
  b.wifeDailyFromSavings = savings
    ? [{ id: `${id}-v`, name: "Trip", amount: savings, method: "Transfer" }]
    : [];
  return b;
}

describe("buildTrendSeries", () => {
  it("takes the latest N budgets and sorts them oldest to newest", () => {
    const budgets = [
      makeBudget("2026-08", 10_000_000, 2_000_000, 1_000_000, 500_000),
      makeBudget("2026-10", 12_000_000, 2_500_000, 1_200_000, 0),
      makeBudget("2026-07", 9_000_000, 1_800_000, 900_000, 100_000),
      makeBudget("2026-09", 11_000_000, 2_200_000, 1_100_000, 250_000)
    ];

    const series = buildTrendSeries(budgets, 3);
    expect(series.map((p) => p.id)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(series[1]).toEqual({
      id: "2026-09",
      totalIncome: 11_000_000,
      fixedTotal: 2_200_000,
      salaryTotal: 1_100_000,
      savingsTotal: 250_000,
      totalExpense: 3_550_000
    });
  });

  it("returns empty array when limit <= 0 or no budgets", () => {
    expect(buildTrendSeries([], 6)).toEqual([]);
    expect(buildTrendSeries([makeBudget("2026-10", 100, 0, 0, 0)], 0)).toEqual([]);
  });
});
