import { describe, expect, it } from "vitest";
import {
  buildTrendSeries,
  computeLinePoints,
  lineAreaPath,
  linePolylinePoints,
  readTrendMode,
  saveTrendMode,
  TREND_MODE_STORAGE_KEY
} from "./trend";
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

describe("trend mode storage", () => {
  it("defaults to bar and reads persisted line or bar choices", () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      }
    };

    expect(readTrendMode(mockStorage)).toBe("bar");

    saveTrendMode("line", mockStorage);
    expect(store.get(TREND_MODE_STORAGE_KEY)).toBe("line");
    expect(readTrendMode(mockStorage)).toBe("line");

    saveTrendMode("bar", mockStorage);
    expect(readTrendMode(mockStorage)).toBe("bar");

    store.set(TREND_MODE_STORAGE_KEY, "unexpected");
    expect(readTrendMode(mockStorage)).toBe("bar");
  });

  it("handles missing or throwing storage gracefully", () => {
    expect(readTrendMode(null)).toBe("bar");
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      }
    };
    expect(readTrendMode(broken)).toBe("bar");
    expect(() => saveTrendMode("line", broken)).not.toThrow();
  });
});

describe("computeLinePoints and SVG geometry", () => {
  it("places labels above when income and expense are far apart", () => {
    const points = computeLinePoints(
      [
        {
          id: "2026-09",
          totalIncome: 10_000_000,
          fixedTotal: 2_000_000,
          salaryTotal: 1_000_000,
          savingsTotal: 500_000,
          totalExpense: 3_500_000
        },
        {
          id: "2026-10",
          totalIncome: 10_000_000,
          fixedTotal: 5_000_000,
          salaryTotal: 3_000_000,
          savingsTotal: 1_000_000,
          totalExpense: 9_000_000
        }
      ],
      10_000_000
    );

    expect(points[0].xPct).toBeCloseTo(25);
    expect(points[0].incomePct).toBe(100);
    expect(points[0].expensePct).toBe(35);
    expect(points[0].incomePlacement).toBe("above");
    expect(points[0].expensePlacement).toBe("above");

    // Close points high on the chart split into above + below.
    expect(points[1].xPct).toBeCloseTo(75);
    expect(points[1].incomePlacement).toBe("above");
    expect(points[1].expensePlacement).toBe("below");
  });

  it("stacks closely clustered low points upward so labels never cross the axis", () => {
    const points = computeLinePoints(
      [
        {
          id: "2026-09",
          totalIncome: 1_000_000,
          fixedTotal: 1_400_000,
          salaryTotal: 0,
          savingsTotal: 0,
          totalExpense: 1_400_000
        },
        {
          id: "2026-10",
          totalIncome: 10_000_000,
          fixedTotal: 0,
          salaryTotal: 0,
          savingsTotal: 0,
          totalExpense: 0
        }
      ],
      10_000_000
    );

    expect(points[0].incomePlacement).toBe("above");
    expect(points[0].expensePlacement).toBe("above-high");

    expect(linePolylinePoints(points, "income")).toBe("25.000,90.000 75.000,0.000");
    expect(lineAreaPath(points, "income")).toBe("M 25.000,100 L 25.000,90.000 L 75.000,0.000 L 75.000,100 Z");
  });
});
