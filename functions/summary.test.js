import { describe, expect, it } from "vitest";
import summary from "./summary.js";

const {
  jakartaParts,
  shiftISODate,
  periodIdForDate,
  latestPeriodIdForDate,
  newPeriodReminderDayKey,
  canMarkWifeFixedPaid,
  canCheckSummaryWindow,
  weeklyTargetDate,
  isWeeklyWindow,
  isMonthlyWindow,
  needsNewPeriodSetupReminder,
  computeWeeklyStats,
  computeMonthlyStats,
  buildWeeklySummaryContent,
  buildMonthlySummaryContent,
  buildNewPeriodReminderContent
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

  it("triggers weekly window on Sunday 19:00+ WIB and Monday grace before 09:00 WIB", () => {
    expect(isWeeklyWindow(new Date("2026-12-20T11:59:00.000Z"))).toBe(false); // Sunday 18:59 WIB
    expect(isWeeklyWindow(new Date("2026-12-20T12:00:00.000Z"))).toBe(true); // Sunday 19:00 WIB
    expect(weeklyTargetDate(new Date("2026-12-21T01:30:00.000Z"))).toBe("2026-12-20"); // Monday 08:30 WIB grace
    expect(weeklyTargetDate(new Date("2026-12-21T02:00:00.000Z"))).toBeNull(); // Monday 09:00 WIB expired
    expect(isWeeklyWindow(new Date("2026-12-21T13:00:00.000Z"))).toBe(false); // Monday 20:00 WIB
    expect(canCheckSummaryWindow(new Date("2026-12-21T05:00:00.000Z"))).toBe(false); // 12:00 WIB daytime
    expect(canCheckSummaryWindow(new Date("2026-12-21T01:30:00.000Z"))).toBe(true); // 08:30 WIB grace
  });

  it("triggers monthly window on periodEnd 19:00+ WIB and next-morning grace before 09:00 WIB", () => {
    const budget = makeBudget({ periodEnd: "2026-12-24" });
    expect(isMonthlyWindow(budget, new Date("2026-12-24T11:59:00.000Z"))).toBe(false); // 18:59 WIB
    expect(isMonthlyWindow(budget, new Date("2026-12-24T12:05:00.000Z"))).toBe(true); // 19:05 WIB
    expect(isMonthlyWindow(budget, new Date("2026-12-25T01:30:00.000Z"))).toBe(true); // 25th 08:30 WIB grace
    expect(isMonthlyWindow(budget, new Date("2026-12-25T02:00:00.000Z"))).toBe(false); // 25th 09:00 WIB expired
    expect(isMonthlyWindow(budget, new Date("2026-12-23T12:05:00.000Z"))).toBe(false);
  });

  it("unlocks wife fixed reminders only from the 1st of the ending month", () => {
    expect(canMarkWifeFixedPaid("2026-12", "2026-12-27")).toBe(false);
    expect(canMarkWifeFixedPaid("2026-12", "2027-01-01")).toBe(true);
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
    expect(enCard.html).toContain("Salary spending pace is on track");
  });

  it("suppresses wife fixed reminders before the 1st, flags fast/deficit pace, and personalizes recipient order", () => {
    const beforeFirst = makeBudget({
      id: "2026-12",
      periodStart: "2026-12-25",
      periodEnd: "2027-01-24",
      husbandIncome: 4000000,
      wifeIncome: 2000000,
      husbandFixed: [{ id: "hf1", name: "Listrik", amount: 1000000, checked: false }],
      wifeFixed: [{ id: "wf1", name: "Internet", amount: 1000000, checked: false }],
      husbandDailyFromSalary: [
        { id: "h1", name: "Belanja Besar", amount: 3500000, date: "2026-12-26" }
      ]
    });
    const earlyStats = computeWeeklyStats({ activeBudget: beforeFirst, todayISO: "2026-12-27" });
    expect(earlyStats.active.unpaidFixedWife).toBe(0);
    expect(earlyStats.active.paceStatus).toBe("fast");

    const fastCard = buildWeeklySummaryContent("id", earlyStats, { recipient: "wife" });
    expect(fastCard.html).toContain("Sisa Anda (Istri)");
    expect(fastCard.html).toContain("Ritme gaji di atas batas aman");
    expect(fastCard.html).not.toContain("tetap istri belum lunas");

    const afterFirst = makeBudget({
      id: "2026-11",
      periodStart: "2026-11-25",
      periodEnd: "2026-12-24",
      husbandIncome: 2000000,
      wifeIncome: 4000000,
      husbandFixed: [{ id: "hf1", name: "Listrik", amount: 500000, checked: false }],
      wifeFixed: [{ id: "wf1", name: "Internet", amount: 500000, checked: false }],
      husbandDailyFromSalary: [
        { id: "h1", name: "Over", amount: 5500000, date: "2026-12-19" }
      ]
    });
    const deficitStats = computeWeeklyStats({ activeBudget: afterFirst, todayISO: "2026-12-20" });
    expect(deficitStats.active.unpaidFixedWife).toBe(1);
    expect(deficitStats.active.paceStatus).toBe("deficit");

    const wifeCard = buildWeeklySummaryContent("id", deficitStats, { recipient: "wife" });
    expect(wifeCard.html).toContain("Sisa gaji defisit");
    expect(wifeCard.html).toContain("Transfer equal split ke suami belum ditandai");
    expect(wifeCard.html.indexOf("tetap istri belum lunas")).toBeLessThan(
      wifeCard.html.indexOf("tetap suami belum lunas")
    );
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


describe("new period reminder", () => {
  it("maps latest period by the 21st card-roll rule", () => {
    expect(latestPeriodIdForDate("2026-12-20")).toBe("2026-11");
    expect(latestPeriodIdForDate("2026-12-21")).toBe("2026-12");
    expect(latestPeriodIdForDate("2026-12-25")).toBe("2026-12");
    expect(latestPeriodIdForDate("2027-01-01")).toBe("2026-12");
  });

  it("uses one dedupe key per notification day (evening or morning grace)", () => {
    const evening = new Date("2026-12-21T12:05:00.000Z"); // 19:05 WIB
    const morningGrace = new Date("2026-12-21T23:30:00.000Z"); // 06:30 WIB next day
    const midday = new Date("2026-12-21T05:00:00.000Z"); // 12:00 WIB
    expect(newPeriodReminderDayKey(evening)).toBe("2026-12-21");
    expect(newPeriodReminderDayKey(morningGrace)).toBe("2026-12-21");
    expect(newPeriodReminderDayKey(midday)).toBe("");
  });

  it("reminds when income or fixed expenses have not been adjusted", () => {
    // No income and no fixed expenses => remind.
    expect(needsNewPeriodSetupReminder(makeBudget({ husbandIncome: 0, wifeIncome: 0, husbandFixed: [], wifeFixed: [] }))).toBe(true);
    // Income set but fixed expenses still empty => remind.
    expect(needsNewPeriodSetupReminder(makeBudget({ husbandIncome: 5000000, wifeIncome: 0, husbandFixed: [], wifeFixed: [] }))).toBe(true);
    // Fixed expenses set but income still zero => remind.
    expect(
      needsNewPeriodSetupReminder(
        makeBudget({ husbandIncome: 0, wifeIncome: 0, husbandFixed: [{ id: "h1", name: "Listrik", amount: 500000 }], wifeFixed: [] })
      )
    ).toBe(true);
    // Both adjusted => no reminder.
    expect(
      needsNewPeriodSetupReminder(
        makeBudget({
          husbandIncome: 5000000,
          wifeIncome: 3000000,
          husbandFixed: [{ id: "h1", name: "Listrik", amount: 500000 }],
          wifeFixed: []
        })
      )
    ).toBe(false);
    // Missing budget doc => remind.
    expect(needsNewPeriodSetupReminder(null)).toBe(true);
  });

  it("builds a bilingual new-period reminder card", () => {
    const budget = makeBudget({
      id: "2026-12",
      title: "January 2027",
      periodStart: "2026-12-25",
      periodEnd: "2027-01-24"
    });

    const idCard = buildNewPeriodReminderContent("id", budget, { createdAt: "2026-12-21T12:05:00.000Z" });
    expect(idCard.html).toContain("Periode baru sudah siap");
    expect(idCard.html).toContain("January 2027");
    expect(idCard.html).toContain("pendapatan atau fixed expense belum disesuaikan");
    expect(idCard.html).toContain("sekali sehari");

    const enCard = buildNewPeriodReminderContent("en", budget, { createdAt: "2026-12-21T12:05:00.000Z" });
    expect(enCard.html).toContain("New period is ready");
    expect(enCard.html).toContain("income amounts or fixed expenses");
    expect(enCard.html).toContain("once per day");
  });
});
