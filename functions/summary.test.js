import { describe, expect, it } from "vitest";
import summary from "./summary.js";

const {
  jakartaParts,
  shiftISODate,
  periodIdForDate,
  isWeeklyWindow,
  isMonthlyWindow,
  computeWeeklyStats,
  computeMonthlyStats,
  buildWeeklySummaryContent,
  buildMonthlySummaryContent
} = summary;

function makeBudget(overrides = {}) {
  return {
    id: "2026-11",
    title: "December 2026",
    periodStart: "2026-11-25",
    periodEnd: "2026-12-24",
    husbandIncome: 10000000,
    wifeIncome: 6000000,
    husbandFixed: [
      { id: "hf1", name: "Listrik", amount: 500000, checked: true },
      { id: "hf2", name: "Internet", amount: 400000, checked: false }
    ],
    wifeFixed: [
      { id: "wf1", name: "Belanja Bulanan", amount: 1100000, checked: true }
    ],
    husbandDailyFromSalary: [],
    husbandDailyFromSavings: [],
    wifeDailyFromSalary: [],
    wifeDailyFromSavings: [],
    transferReceived: false,
    ...overrides
  };
}

describe("summary schedule windows (Asia/Jakarta)", () => {
  it("converts UTC timestamps to Asia/Jakarta calendar fields", () => {
    // 2026-12-20 12:30 UTC == 2026-12-20 19:30 WIB (Sunday evening)
    const parts = jakartaParts(new Date("2026-12-20T12:30:00.000Z"));
    expect(parts).toEqual({
      dateISO: "2026-12-20",
      hour: 19,
      minute: 30,
      weekday: "Sun"
    });
  });

  it("triggers weekly window only on Sunday at or after 19:00 WIB", () => {
    expect(isWeeklyWindow(new Date("2026-12-20T11:59:00.000Z"))).toBe(false); // 18:59 WIB
    expect(isWeeklyWindow(new Date("2026-12-20T12:00:00.000Z"))).toBe(true); // 19:00 WIB
    expect(isWeeklyWindow(new Date("2026-12-21T13:00:00.000Z"))).toBe(false); // Monday 20:00 WIB
  });

  it("triggers monthly window on the periodEnd date at or after 19:00 WIB", () => {
    const budget = makeBudget({ periodEnd: "2026-12-24" });
    expect(isMonthlyWindow(budget, new Date("2026-12-24T11:59:00.000Z"))).toBe(false);
    expect(isMonthlyWindow(budget, new Date("2026-12-24T12:05:00.000Z"))).toBe(true);
    expect(isMonthlyWindow(budget, new Date("2026-12-23T12:05:00.000Z"))).toBe(false);
  });

  it("maps dates to the 25th-to-24th period id", () => {
    expect(periodIdForDate("2026-12-24")).toBe("2026-11");
    expect(periodIdForDate("2026-12-25")).toBe("2026-12");
    expect(shiftISODate("2026-12-20", -6)).toBe("2026-12-14");
  });
});

describe("computeWeeklyStats & buildWeeklySummaryContent", () => {
  it("aggregates 7-day totals across period boundary, compares previous week, and computes daily allowance", () => {
    const prevBudget = makeBudget({
      id: "2026-11",
      title: "December 2026",
      periodStart: "2026-11-25",
      periodEnd: "2026-12-24",
      husbandDailyFromSalary: [
        { id: "p1", name: "Bensin", amount: 150000, method: "QRIS · Bank Jago", date: "2026-12-22" },
        { id: "p2", name: "Makan", amount: 100000, method: "QRIS · Bank Jago", date: "2026-12-15" }
      ]
    });
    const activeBudget = makeBudget({
      id: "2026-12",
      title: "January 2027",
      periodStart: "2026-12-25",
      periodEnd: "2027-01-24",
      husbandDailyFromSalary: [
        { id: "a1", name: "Belanja", amount: 300000, method: "QRIS · Bank Jago", date: "2026-12-26" }
      ],
      wifeDailyFromSavings: [
        { id: "a2", name: "Kado", amount: 250000, method: "Transfer · BCA", date: "2026-12-27" }
      ]
    });

    // Sunday 2026-12-27 -> window 2026-12-21..2026-12-27 (captures p1 from prevBudget + a1,a2 from activeBudget)
    const stats = computeWeeklyStats({
      budgets: [prevBudget],
      activeBudget,
      todayISO: "2026-12-27"
    });

    expect(stats.windowStart).toBe("2026-12-21");
    expect(stats.windowEnd).toBe("2026-12-27");
    expect(stats.current.total).toBe(700000);
    expect(stats.current.count).toBe(3);
    expect(stats.current.fromSalary).toBe(450000);
    expect(stats.current.fromSavings).toBe(250000);
    expect(stats.current.husbandTotal).toBe(450000);
    expect(stats.current.wifeTotal).toBe(250000);
    expect(stats.current.topItems[0].name).toBe("Belanja");
    expect(stats.current.topMethod).toMatchObject({ method: "QRIS · Bank Jago", total: 450000, count: 2 });
    expect(stats.previous.total).toBe(100000);
    expect(stats.delta).toBe(600000);
    expect(stats.deltaPercent).toBe(600);
    // Remaining days from 2026-12-27 to 2027-01-24 = 28 days
    expect(stats.active.remainingDays).toBe(28);
    expect(stats.active.unpaidFixedHusband).toBe(1);
    expect(stats.active.unpaidFixedWife).toBe(0);

    const idCard = buildWeeklySummaryContent("id", stats, { createdAt: "2026-12-27T12:05:00.000Z" });
    expect(idCard.html).toContain("Rekapan Mingguan");
    expect(idCard.html).toContain("Rp 700.000");
    expect(idCard.html).toContain("1 tetap suami belum lunas");
    expect(idCard.html).not.toContain("dari perangkat lain");

    const enCard = buildWeeklySummaryContent("en", stats, { createdAt: "2026-12-27T12:05:00.000Z" });
    expect(enCard.html).toContain("Weekly Recap");
    expect(enCard.html).toContain("Safe daily allowance");
  });
});

describe("computeMonthlyStats & buildMonthlySummaryContent", () => {
  it("computes cash flow, ratios, patterns and previous-period delta", () => {
    const prevBudget = makeBudget({
      id: "2026-10",
      title: "November 2026",
      husbandDailyFromSalary: [{ id: "x1", name: "Kopi", amount: 1000000, date: "2026-11-10" }],
      wifeDailyFromSavings: [{ id: "x2", name: "Liburan", amount: 500000, date: "2026-11-12" }]
    });
    const budget = makeBudget({
      id: "2026-11",
      title: "December 2026",
      husbandDailyFromSalary: [
        { id: "d1", name: "Makan", amount: 1200000, method: "QRIS · Bank Jago", date: "2026-12-05" },
        { id: "d2", name: "Bensin", amount: 300000, method: "QRIS · Bank Jago", date: "2026-12-05" }
      ],
      wifeDailyFromSalary: [
        { id: "d3", name: "Skincare", amount: 500000, method: "Transfer · BCA", date: "2026-12-10" }
      ],
      husbandDailyFromSavings: [
        { id: "d4", name: "Servis Motor", amount: 800000, method: "Cash · Bank Jago", date: "2026-12-14" }
      ]
    });

    const stats = computeMonthlyStats({ budget, prevBudget });

    expect(stats.balances.totalIncome).toBe(16000000);
    expect(stats.balances.totalFixed).toBe(2000000);
    expect(stats.balances.totalDailySalary).toBe(2000000);
    expect(stats.balances.totalDailySavings).toBe(800000);
    expect(stats.balances.netFromIncome).toBe(12000000);
    expect(stats.ratios).toEqual({ fixedPercent: 13, salaryDailyPercent: 13, savedPercent: 75 });
    expect(stats.patterns.peakDay).toEqual({ date: "2026-12-05", total: 1500000 });
    expect(stats.patterns.topItems[0].name).toBe("Makan");
    expect(stats.comparison.salaryDelta).toBe(1000000);
    expect(stats.comparison.savingsDelta).toBe(300000);

    const idCard = buildMonthlySummaryContent("id", stats, { createdAt: "2026-12-24T12:05:00.000Z" });
    expect(idCard.html).toContain("Rekapan Akhir Periode");
    expect(idCard.html).toContain("Sisa gaji bersih:");
    expect(idCard.html).toContain("Rp 12.000.000");
    expect(idCard.html).toContain("/hari");

    const enCard = buildMonthlySummaryContent("en", stats, { createdAt: "2026-12-24T12:05:00.000Z" });
    expect(enCard.html).toContain("Period-End Recap");
    expect(enCard.html).toContain("Net salary surplus:");
    expect(enCard.html).toContain("/day");
  });
});
