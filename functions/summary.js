/**
 * Pure helpers for scheduled weekly (Sunday night) and period-end (24th night)
 * Telegram recap notifications.
 *
 * Kept free of Firebase imports so all date math, aggregations and bilingual
 * card formatting can be unit-tested with Vitest.
 */

const {
  NOTIFICATION_TIME_ZONE,
  escapeHtml,
  formatDate,
  formatRupiah,
  footer
} = require("./changes");

const SUMMARY_START_HOUR = 19; // 19:00 WIB
const SUMMARY_GRACE_END_HOUR = 9; // Catch delayed midnight/early-morning runs until 09:00 WIB

const DAILY_BUCKETS = [
  { key: "husbandDailyFromSalary", person: "husband", source: "salary" },
  { key: "husbandDailyFromSavings", person: "husband", source: "savings" },
  { key: "wifeDailyFromSalary", person: "wife", source: "salary" },
  { key: "wifeDailyFromSavings", person: "wife", source: "savings" }
];

const SUMMARY_TEXT = {
  id: {
    weeklyTitle: "Rekapan Mingguan",
    monthlyTitle: "Rekapan Akhir Periode",
    thisWeek: "7 hari terakhir",
    transactions: "transaksi",
    fromSalary: "Dari gaji",
    fromSavings: "Dari tabungan",
    husband: "Suami",
    wife: "Istri",
    vsLastWeek: "Vs minggu lalu",
    sameAsLastWeek: "Sama dengan minggu lalu",
    noLastWeek: "Belum ada data minggu lalu",
    topSpending: "Pengeluaran terbesar",
    topMethod: "Metode terbanyak",
    remainingBudget: "Sisa anggaran gaji",
    yourRemaining: "Sisa Anda",
    safePerDay: "Batas aman harian",
    daysLeft: "hari tersisa",
    periodEndsTonight: "Periode berakhir malam ini",
    paceOnTrack: "Ritme gaji masih aman",
    paceFast: "Ritme gaji di atas batas aman",
    paceDeficit: "Sisa gaji defisit",
    reminders: "Pengingat",
    unpaidFixedHusband: "tetap suami belum lunas",
    unpaidFixedWife: "tetap istri belum lunas",
    waitingTransfer: "Menunggu transfer equal split",
    waitingTransferHusband: "Menunggu transfer equal split dari istri",
    waitingTransferWife: "Transfer equal split ke suami belum ditandai",
    cashflow: "Arus kas periode ini",
    income: "Pemasukan",
    fixed: "Pengeluaran tetap",
    fixedAllPaid: "semua lunas",
    fixedUnpaid: "belum lunas",
    dailySalary: "Harian (gaji)",
    dailySavings: "Harian (tabungan)",
    savingsNote: "dana di luar pemasukan bulan ini",
    netSurplus: "Sisa gaji bersih",
    netDeficit: "Defisit terhadap gaji",
    ratios: "Porsi dari pemasukan",
    savedRatio: "tersisa",
    vsLastPeriod: "Vs periode lalu",
    patterns: "Pola belanja",
    avgPerDay: "Rata-rata harian",
    perDayUnit: "/hari",
    peakDay: "Hari paling boros",
    noDailySpending: "Belum ada pengeluaran harian",
    closingSurplus: "Surplus gaji siap masuk tabungan atau periode berikutnya.",
    closingBalanced: "Pemasukan dan pengeluaran dari gaji tepat seimbang.",
    closingDeficit: "Pengeluaran gaji melebihi pemasukan periode ini.",
    newPeriodTitle: "Periode baru sudah siap",
    newPeriodBody: "Periode anggaran baru sudah dibuat, tapi belum ada transaksi harian yang dicatat.",
    newPeriodBodyShort: "Belum ada transaksi harian",
    newPeriodHint: "Pengingat ini dikirim sekali sehari selama periode baru masih kosong."
  },
  en: {
    weeklyTitle: "Weekly Recap",
    monthlyTitle: "Period-End Recap",
    thisWeek: "Last 7 days",
    transactions: "transactions",
    fromSalary: "From salary",
    fromSavings: "From savings",
    husband: "Husband",
    wife: "Wife",
    vsLastWeek: "Vs previous week",
    sameAsLastWeek: "Same as previous week",
    noLastWeek: "No previous week data",
    topSpending: "Top expenses",
    topMethod: "Top method",
    remainingBudget: "Remaining salary budget",
    yourRemaining: "Your remaining",
    safePerDay: "Safe daily allowance",
    daysLeft: "days left",
    periodEndsTonight: "Period ends tonight",
    paceOnTrack: "Salary spending pace is on track",
    paceFast: "Salary spending pace is above safe limit",
    paceDeficit: "Salary budget deficit",
    reminders: "Reminders",
    unpaidFixedHusband: "husband fixed unpaid",
    unpaidFixedWife: "wife fixed unpaid",
    waitingTransfer: "Waiting for equal split transfer",
    waitingTransferHusband: "Waiting for equal split transfer from wife",
    waitingTransferWife: "Equal split transfer to husband not marked yet",
    cashflow: "Period cash flow",
    income: "Income",
    fixed: "Fixed expenses",
    fixedAllPaid: "all paid",
    fixedUnpaid: "unpaid",
    dailySalary: "Daily (salary)",
    dailySavings: "Daily (savings)",
    savingsNote: "outside this month's income",
    netSurplus: "Net salary surplus",
    netDeficit: "Salary deficit",
    ratios: "Share of income",
    savedRatio: "remaining",
    vsLastPeriod: "Vs previous period",
    patterns: "Spending patterns",
    avgPerDay: "Daily average",
    perDayUnit: "/day",
    peakDay: "Highest-spend day",
    noDailySpending: "No daily spending recorded",
    closingSurplus: "Salary surplus is ready for savings or the next period.",
    closingBalanced: "Income and salary-funded spending balanced out exactly.",
    closingDeficit: "Salary-funded spending exceeded this period's income.",
    newPeriodTitle: "New period is ready",
    newPeriodBody: "A new budget period has been created, but no daily transactions have been recorded yet.",
    newPeriodBodyShort: "No daily transactions yet",
    newPeriodHint: "This reminder is sent once per day while the new period is still empty."
  }
};

/** Extract calendar & clock fields in `Asia/Jakarta` for any Date. */
function jakartaParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NOTIFICATION_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23"
  }).formatToParts(now);

  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const hour = Number(map.hour) % 24;
  return {
    dateISO: `${map.year}-${map.month}-${map.day}`,
    hour,
    minute: Number(map.minute),
    weekday: map.weekday
  };
}

function parseUTCDate(dateISO) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO || ""));
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

/** Shift a `YYYY-MM-DD` date by `deltaDays` without local timezone drift. */
function shiftISODate(dateISO, deltaDays) {
  const date = parseUTCDate(dateISO);
  if (!date) return "";
  date.setUTCDate(date.getUTCDate() + deltaDays);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Whole calendar days from `startISO` to `endISO` (`end - start`). */
function diffDays(startISO, endISO) {
  const start = parseUTCDate(startISO);
  const end = parseUTCDate(endISO);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
}

function nextMonthId(id) {
  const [year, month] = String(id).split("-").map(Number);
  if (month >= 12) return `${year + 1}-01`;
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function previousPeriodId(id) {
  const [year, month] = String(id).split("-").map(Number);
  if (month <= 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

/** Active 25th-to-24th period id containing `dateISO` (`YYYY-MM-DD`). */
function periodIdForDate(dateISO) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO || ""));
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (day >= 25) return `${year}-${String(month).padStart(2, "0")}`;
  return previousPeriodId(`${year}-${String(month).padStart(2, "0")}`);
}

function periodRangeForBudget(budget) {
  const id = String(budget?.id || "");
  return {
    start: budget?.periodStart || `${id}-25`,
    end: budget?.periodEnd || `${nextMonthId(id)}-24`
  };
}

/** Wife's fixed expenses unlock on the 1st of the period's ending month. */
function canMarkWifeFixedPaid(id, todayISO) {
  if (!id || !todayISO) return true;
  return String(todayISO) >= `${nextMonthId(id)}-01`;
}

/** True during evening send hours or the next-morning grace window. */
function canCheckSummaryWindow(
  now = new Date(),
  startHour = SUMMARY_START_HOUR,
  graceEndHour = SUMMARY_GRACE_END_HOUR
) {
  const { hour } = jakartaParts(now);
  return hour >= startHour || hour < graceEndHour;
}

/**
 * Target Sunday `YYYY-MM-DD` when in Sunday evening (19:00+ WIB) or Monday
 * morning grace window (before 09:00 WIB), else null.
 */
function weeklyTargetDate(
  now = new Date(),
  startHour = SUMMARY_START_HOUR,
  graceEndHour = SUMMARY_GRACE_END_HOUR
) {
  const { dateISO, weekday, hour } = jakartaParts(now);
  if (weekday === "Sun" && hour >= startHour) return dateISO;
  if (weekday === "Mon" && hour < graceEndHour) return shiftISODate(dateISO, -1);
  return null;
}

/** True on Sunday evening (19:00+ WIB) or Monday morning grace window. */
function isWeeklyWindow(
  now = new Date(),
  startHour = SUMMARY_START_HOUR,
  graceEndHour = SUMMARY_GRACE_END_HOUR
) {
  return Boolean(weeklyTargetDate(now, startHour, graceEndHour));
}

/**
 * True on `budget`'s closing evening (19:00+ WIB) or the next-morning grace
 * window (before 09:00 WIB).
 */
function isMonthlyWindow(
  budget,
  now = new Date(),
  startHour = SUMMARY_START_HOUR,
  graceEndHour = SUMMARY_GRACE_END_HOUR
) {
  if (!budget || !budget.id) return false;
  const { dateISO, hour } = jakartaParts(now);
  const endISO = periodRangeForBudget(budget).end;
  if (dateISO === endISO && hour >= startHour) return true;
  return dateISO === shiftISODate(endISO, 1) && hour < graceEndHour;
}

function sumAmount(items) {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, item) => sum + (Number(item?.amount) || 0), 0);
}

/** Resolve a daily item's local Jakarta calendar date (`YYYY-MM-DD`). */
function resolveItemDate(item) {
  if (!item || typeof item !== "object") return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(item.date || ""))) {
    return String(item.date);
  }
  if (item.createdAt) {
    const parsed = new Date(item.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return jakartaParts(parsed).dateISO;
    }
  }
  return null;
}

/** Flatten daily items across budgets without duplicating shared entries. */
function collectDailyItems(budgets) {
  const list = Array.isArray(budgets) ? budgets.filter(Boolean) : [];
  const seen = new Set();
  const entries = [];

  for (const budget of list) {
    for (const bucket of DAILY_BUCKETS) {
      const items = Array.isArray(budget[bucket.key]) ? budget[bucket.key] : [];
      items.forEach((item, index) => {
        if (!item || typeof item !== "object") return;
        const dedupeKey = item.id ? `${bucket.key}:${item.id}` : `${budget.id}:${bucket.key}:#${index}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
        entries.push({
          name: String(item.name || "—"),
          amount: Number(item.amount) || 0,
          method: String(item.method || "").trim(),
          date: resolveItemDate(item),
          person: bucket.person,
          source: bucket.source
        });
      });
    }
  }
  return entries;
}

function summarizeDailyEntries(entries) {
  let total = 0;
  let fromSalary = 0;
  let fromSavings = 0;
  let husbandTotal = 0;
  let wifeTotal = 0;
  const byMethod = new Map();
  const byDay = new Map();

  for (const entry of entries) {
    const amount = entry.amount;
    total += amount;
    if (entry.source === "salary") fromSalary += amount;
    else fromSavings += amount;
    if (entry.person === "husband") husbandTotal += amount;
    else wifeTotal += amount;

    if (entry.method) {
      const current = byMethod.get(entry.method) || { method: entry.method, total: 0, count: 0 };
      current.total += amount;
      current.count += 1;
      byMethod.set(entry.method, current);
    }

    if (entry.date) {
      byDay.set(entry.date, (byDay.get(entry.date) || 0) + amount);
    }
  }

  const topItems = [...entries]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  const topMethod = [...byMethod.values()].sort(
    (a, b) => b.total - a.total || b.count - a.count
  )[0] || null;

  let peakDay = null;
  for (const [date, dayTotal] of byDay.entries()) {
    if (!peakDay || dayTotal > peakDay.total || (dayTotal === peakDay.total && date > peakDay.date)) {
      peakDay = { date, total: dayTotal };
    }
  }

  return {
    total,
    count: entries.length,
    fromSalary,
    fromSavings,
    husbandTotal,
    wifeTotal,
    topItems,
    topMethod,
    peakDay
  };
}

function computePeriodBalances(budget) {
  const husbandIncome = Number(budget?.husbandIncome) || 0;
  const wifeIncome = Number(budget?.wifeIncome) || 0;
  const totalIncome = husbandIncome + wifeIncome;
  const husbandFixedTotal = sumAmount(budget?.husbandFixed);
  const wifeFixedTotal = sumAmount(budget?.wifeFixed);
  const totalFixed = husbandFixedTotal + wifeFixedTotal;
  const husbandDailySalary = sumAmount(budget?.husbandDailyFromSalary);
  const husbandDailySavings = sumAmount(budget?.husbandDailyFromSavings);
  const wifeDailySalary = sumAmount(budget?.wifeDailyFromSalary);
  const wifeDailySavings = sumAmount(budget?.wifeDailyFromSavings);
  const totalDailySalary = husbandDailySalary + wifeDailySalary;
  const totalDailySavings = husbandDailySavings + wifeDailySavings;

  const husbandAfterFixed = husbandIncome - husbandFixedTotal;
  const wifeAfterFixed = wifeIncome - wifeFixedTotal;
  const equalSplitTransfer = (husbandAfterFixed - wifeAfterFixed) / 2;
  const equalSplitAmount = husbandAfterFixed - equalSplitTransfer;
  const waitingTransferAmount =
    equalSplitTransfer < 0 && !budget?.transferReceived ? -equalSplitTransfer : 0;
  const husbandSalaryPlan = equalSplitAmount - waitingTransferAmount;
  const husbandSalaryRemaining = husbandSalaryPlan - husbandDailySalary;
  const wifeSalaryRemaining = equalSplitAmount - wifeDailySalary;

  const unpaidFixedHusband = (Array.isArray(budget?.husbandFixed) ? budget.husbandFixed : [])
    .filter((item) => !item?.checked).length;
  const unpaidFixedWife = (Array.isArray(budget?.wifeFixed) ? budget.wifeFixed : [])
    .filter((item) => !item?.checked).length;

  return {
    husbandIncome,
    wifeIncome,
    totalIncome,
    husbandFixedTotal,
    wifeFixedTotal,
    totalFixed,
    husbandDailySalary,
    husbandDailySavings,
    wifeDailySalary,
    wifeDailySavings,
    totalDailySalary,
    totalDailySavings,
    totalSpending: totalFixed + totalDailySalary + totalDailySavings,
    netFromIncome: totalIncome - totalFixed - totalDailySalary,
    husbandSalaryRemaining,
    wifeSalaryRemaining,
    totalSalaryRemaining: husbandSalaryRemaining + wifeSalaryRemaining,
    waitingTransferAmount,
    unpaidFixedHusband,
    unpaidFixedWife,
    unpaidFixedCount: unpaidFixedHusband + unpaidFixedWife
  };
}

/** Aggregate 7-day stats (with previous-week comparison and remaining allowance). */
function computeWeeklyStats({ budgets = [], activeBudget = null, todayISO }) {
  const windowEnd = todayISO;
  const windowStart = shiftISODate(todayISO, -6);
  const prevEnd = shiftISODate(windowStart, -1);
  const prevStart = shiftISODate(prevEnd, -6);

  const allEntries = collectDailyItems([activeBudget, ...budgets]);
  const thisWeekEntries = allEntries.filter(
    (entry) => entry.date && entry.date >= windowStart && entry.date <= windowEnd
  );
  const prevWeekEntries = allEntries.filter(
    (entry) => entry.date && entry.date >= prevStart && entry.date <= prevEnd
  );

  const current = summarizeDailyEntries(thisWeekEntries);
  const previous = summarizeDailyEntries(prevWeekEntries);
  const hasPrev = previous.count > 0;
  const delta = current.total - previous.total;
  const deltaPercent = hasPrev && previous.total > 0
    ? Math.round((Math.abs(delta) / previous.total) * 100)
    : null;

  const salaryAvgPerDay = Math.round(current.fromSalary / 7);
  const totalAvgPerDay = Math.round(current.total / 7);

  let active = null;
  if (activeBudget) {
    const balances = computePeriodBalances(activeBudget);
    const range = periodRangeForBudget(activeBudget);
    // On Sunday night, count full days left starting Monday morning.
    const remainingDays = Math.max(0, diffDays(todayISO, range.end));
    const safeDailyAllowance = remainingDays > 0
      ? (balances.totalSalaryRemaining <= 0 ? 0 : Math.floor(balances.totalSalaryRemaining / remainingDays))
      : null;

    let paceStatus = null;
    if (balances.totalSalaryRemaining < 0) {
      paceStatus = "deficit";
    } else if (remainingDays > 0 && safeDailyAllowance !== null) {
      paceStatus = salaryAvgPerDay > safeDailyAllowance && current.fromSalary > 0 ? "fast" : "on_track";
    }

    const wifeFixedTrackable = canMarkWifeFixedPaid(activeBudget.id, todayISO);

    active = {
      id: activeBudget.id,
      title: activeBudget.title || activeBudget.id,
      periodEnd: range.end,
      remainingDays,
      safeDailyAllowance,
      paceStatus,
      husbandSalaryRemaining: balances.husbandSalaryRemaining,
      wifeSalaryRemaining: balances.wifeSalaryRemaining,
      totalSalaryRemaining: balances.totalSalaryRemaining,
      unpaidFixedHusband: balances.unpaidFixedHusband,
      unpaidFixedWife: wifeFixedTrackable ? balances.unpaidFixedWife : 0,
      waitingTransferAmount: balances.waitingTransferAmount
    };
  }

  return {
    windowStart,
    windowEnd,
    current,
    salaryAvgPerDay,
    totalAvgPerDay,
    previous: { total: previous.total, count: previous.count, hasData: hasPrev },
    delta,
    deltaPercent,
    active
  };
}

/** Aggregate full-period stats (cash flow, ratios, patterns and previous-period delta). */
function computeMonthlyStats({ budget, prevBudget = null }) {
  const balances = computePeriodBalances(budget);
  const range = periodRangeForBudget(budget);
  const periodDays = Math.max(1, diffDays(range.start, range.end) + 1);
  const entries = collectDailyItems([budget]);
  const patterns = summarizeDailyEntries(entries);

  const fixedPercent = balances.totalIncome > 0
    ? Math.round((balances.totalFixed / balances.totalIncome) * 100)
    : 0;
  const salaryDailyPercent = balances.totalIncome > 0
    ? Math.round((balances.totalDailySalary / balances.totalIncome) * 100)
    : 0;
  const savedPercent = balances.totalIncome > 0
    ? Math.round((balances.netFromIncome / balances.totalIncome) * 100)
    : 0;

  let comparison = null;
  if (prevBudget) {
    const prevBalances = computePeriodBalances(prevBudget);
    if (prevBalances.totalIncome > 0 || prevBalances.totalSpending > 0) {
      comparison = {
        prevTitle: prevBudget.title || prevBudget.id,
        spendingDelta: balances.totalSpending - prevBalances.totalSpending,
        salaryDelta: balances.totalDailySalary - prevBalances.totalDailySalary,
        savingsDelta: balances.totalDailySavings - prevBalances.totalDailySavings
      };
    }
  }

  return {
    id: budget.id,
    title: budget.title || budget.id,
    periodStart: range.start,
    periodEnd: range.end,
    periodDays,
    balances,
    ratios: { fixedPercent, salaryDailyPercent, savedPercent },
    patterns: {
      ...patterns,
      avgPerDay: Math.round((balances.totalDailySalary + balances.totalDailySavings) / periodDays)
    },
    comparison
  };
}

function formatSignedRupiah(amount) {
  const num = Number(amount) || 0;
  const prefix = num > 0 ? "+" : num < 0 ? "−" : "";
  return `${prefix}${formatRupiah(Math.abs(num))}`;
}

function formatDeltaLine(lang, delta, deltaPercent) {
  const text = SUMMARY_TEXT[lang];
  if (delta === 0) return text.sameAsLastWeek;
  const arrow = delta > 0 ? "📈" : "📉";
  const pct = deltaPercent !== null ? ` (${deltaPercent}%)` : "";
  return `${arrow} ${formatSignedRupiah(delta)}${pct}`;
}

function personLabel(lang, person) {
  const text = SUMMARY_TEXT[lang];
  return person === "wife" ? text.wife : text.husband;
}

/** Order husband/wife values so a personalized recipient sees their own figure first. */
function spousePairLine(lang, recipient, husbandAmount, wifeAmount, highlightSelf = false) {
  const text = SUMMARY_TEXT[lang];
  const husbandLabel =
    highlightSelf && recipient === "husband" ? `${text.yourRemaining} (${text.husband})` : text.husband;
  const wifeLabel =
    highlightSelf && recipient === "wife" ? `${text.yourRemaining} (${text.wife})` : text.wife;
  const first =
    recipient === "wife"
      ? `${wifeLabel}: ${formatRupiah(wifeAmount)}`
      : `${husbandLabel}: ${formatRupiah(husbandAmount)}`;
  const second =
    recipient === "wife"
      ? `${husbandLabel}: ${formatRupiah(husbandAmount)}`
      : `${wifeLabel}: ${formatRupiah(wifeAmount)}`;
  return `• ${first} · ${second}`;
}

function waitingTransferText(lang, recipient) {
  const text = SUMMARY_TEXT[lang];
  if (recipient === "husband") return text.waitingTransferHusband;
  if (recipient === "wife") return text.waitingTransferWife;
  return text.waitingTransfer;
}

function weeklyReminders(lang, active, recipient) {
  const text = SUMMARY_TEXT[lang];
  const husbandReminder =
    active.unpaidFixedHusband > 0 ? `• ${active.unpaidFixedHusband} ${text.unpaidFixedHusband}` : null;
  const wifeReminder =
    active.unpaidFixedWife > 0 ? `• ${active.unpaidFixedWife} ${text.unpaidFixedWife}` : null;
  const ordered =
    recipient === "wife" ? [wifeReminder, husbandReminder] : [husbandReminder, wifeReminder];
  const list = ordered.filter(Boolean);
  if (active.waitingTransferAmount > 0) {
    list.push(`• ${waitingTransferText(lang, recipient)}: ${formatRupiah(active.waitingTransferAmount)}`);
  }
  return list;
}

/** Compose Telegram title/body/html for the Sunday-night weekly recap. */
function buildWeeklySummaryContent(lang, stats, meta = {}) {
  const text = SUMMARY_TEXT[lang];
  const recipient = meta.recipient === "husband" || meta.recipient === "wife" ? meta.recipient : null;
  const { current, salaryAvgPerDay = 0, previous, delta, deltaPercent, active } = stats;
  const rangeText = `${formatDate(stats.windowStart)} – ${formatDate(stats.windowEnd)}`;
  const subTitle = active?.title ? `${rangeText} · ${active.title}` : rangeText;

  const lines = [
    `📅 <b>${escapeHtml(text.weeklyTitle)}</b>`,
    `<i>${escapeHtml(subTitle)}</i>`,
    "",
    `<b>${escapeHtml(text.thisWeek)}:</b> ${escapeHtml(formatRupiah(current.total))} (${current.count} ${escapeHtml(text.transactions)})`
  ];

  if (current.count > 0) {
    lines.push(
      `• ${escapeHtml(text.fromSalary)}: ${escapeHtml(formatRupiah(current.fromSalary))}`,
      `• ${escapeHtml(text.fromSavings)}: ${escapeHtml(formatRupiah(current.fromSavings))}`,
      escapeHtml(spousePairLine(lang, recipient, current.husbandTotal, current.wifeTotal))
    );
  }

  lines.push(
    "",
    `<b>${escapeHtml(text.vsLastWeek)}:</b> ${escapeHtml(previous.hasData ? formatDeltaLine(lang, delta, deltaPercent) : text.noLastWeek)}`
  );

  if (current.topItems.length > 0) {
    lines.push("", `<b>${escapeHtml(text.topSpending)}</b>`);
    current.topItems.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${escapeHtml(item.name)} — <b>${escapeHtml(formatRupiah(item.amount))}</b> <i>(${escapeHtml(personLabel(lang, item.person))})</i>`
      );
    });
  }

  if (current.topMethod) {
    lines.push(
      "",
      `<b>${escapeHtml(text.topMethod)}:</b> ${escapeHtml(current.topMethod.method)} (${escapeHtml(formatRupiah(current.topMethod.total))} · ${current.topMethod.count}x)`
    );
  }

  if (active) {
    lines.push(
      "",
      `<b>${escapeHtml(text.remainingBudget)}:</b> ${escapeHtml(formatRupiah(active.totalSalaryRemaining))}`,
      escapeHtml(
        spousePairLine(
          lang,
          recipient,
          active.husbandSalaryRemaining,
          active.wifeSalaryRemaining,
          true
        )
      )
    );

    if (active.paceStatus === "deficit") {
      lines.push(
        `⚠️ <b>${escapeHtml(text.paceDeficit)}:</b> ${escapeHtml(formatSignedRupiah(active.totalSalaryRemaining))}`
      );
    } else if (active.remainingDays > 0 && active.safeDailyAllowance !== null) {
      lines.push(
        `<b>${escapeHtml(text.safePerDay)}:</b> ${escapeHtml(formatRupiah(active.safeDailyAllowance))} <i>(${active.remainingDays} ${escapeHtml(text.daysLeft)})</i>`
      );
      if (active.paceStatus === "fast") {
        lines.push(
          `⚡ <i>${escapeHtml(text.paceFast)} (${escapeHtml(formatRupiah(salaryAvgPerDay))}${escapeHtml(text.perDayUnit)})</i>`
        );
      } else if (active.paceStatus === "on_track" && current.fromSalary > 0) {
        lines.push(
          `✅ <i>${escapeHtml(text.paceOnTrack)} (${escapeHtml(formatRupiah(salaryAvgPerDay))}${escapeHtml(text.perDayUnit)})</i>`
        );
      }
    } else {
      lines.push(`<i>${escapeHtml(text.periodEndsTonight)}</i>`);
    }

    const reminders = weeklyReminders(lang, active, recipient);
    if (reminders.length > 0) {
      lines.push("", `<b>${escapeHtml(text.reminders)}</b>`, ...reminders.map(escapeHtml));
    }
  }

  lines.push("", footer(lang, { ...meta, system: true, createdAt: meta.createdAt || new Date().toISOString() }));

  return {
    title: `📅 ${text.weeklyTitle}`,
    body: `${rangeText} · ${formatRupiah(current.total)}`,
    html: lines.join("\n")
  };
}

/** Latest dashboard period id using the 21st card-roll rule (Jakarta calendar). */
function latestPeriodIdForDate(dateISO) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO || ""));
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const startMonth = day >= 21 ? month : month - 1;
  const [targetYear, targetMonth] = startMonth <= 0 ? [year - 1, 12] : [year, startMonth];
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
}

/**
 * Dedupe key for the daily new-period reminder. Evening uses today's Jakarta
 * date; the morning grace window maps to the previous evening's date so the
 * same reminder is sent at most once per notification day.
 */
function newPeriodReminderDayKey(
  now = new Date(),
  startHour = SUMMARY_START_HOUR,
  graceEndHour = SUMMARY_GRACE_END_HOUR
) {
  const { dateISO, hour } = jakartaParts(now);
  if (hour < graceEndHour) return shiftISODate(dateISO, -1);
  if (hour >= startHour) return dateISO;
  return "";
}

function isAutoSeededDailyItem(item) {
  const name = String(item?.name || "").trim().toLowerCase();
  const method = String(item?.method || "").trim().toLowerCase();
  const amount = Number(item?.amount) || 0;
  return name === "sedekah jariyah" && amount === 30000 && method === "auto donate";
}

/**
 * True when a newly-created period still has no user-entered daily data.
 * The default auto-seeded "Sedekah Jariyah" row is ignored so a budget created
 * from the previous period still qualifies for the reminder.
 */
function isBudgetWithoutDailyChanges(budget) {
  if (!budget || typeof budget !== "object") return false;
  const buckets = [
    "husbandDailyFromSalary",
    "husbandDailyFromSavings",
    "wifeDailyFromSalary",
    "wifeDailyFromSavings"
  ];
  for (const key of buckets) {
    const items = Array.isArray(budget[key]) ? budget[key] : [];
    for (const item of items) {
      if (key === "husbandDailyFromSalary" && isAutoSeededDailyItem(item)) continue;
      return false;
    }
  }
  return true;
}

function monthTitleForId(id, lang = "id") {
  const [year, month] = String(id || "").split("-").map(Number);
  const end = new Date(year, month || 1, 24);
  return `${end.toLocaleString(lang === "id" ? "id-ID" : "en-US", { month: "long" })} ${end.getFullYear()}`;
}

/** Compose Telegram title/body/html for a daily "new period, still empty" reminder. */
function buildNewPeriodReminderContent(lang, budget, meta = {}) {
  const text = SUMMARY_TEXT[lang];
  const title = String(budget?.title || monthTitleForId(budget?.id, lang));
  const range = periodRangeForBudget(budget);
  const rangeText = `${formatDate(range.start)} – ${formatDate(range.end)}`;

  const lines = [
    `🗓️ <b>${escapeHtml(text.newPeriodTitle)}</b>`,
    `<i>${escapeHtml(title)} · ${escapeHtml(rangeText)}</i>`,
    "",
    escapeHtml(text.newPeriodBody),
    "",
    `<i>${escapeHtml(text.newPeriodHint)}</i>`,
    "",
    footer(lang, { ...meta, system: true, createdAt: meta.createdAt || new Date().toISOString() })
  ];

  return {
    title: `🗓️ ${text.newPeriodTitle}`,
    body: `${title} · ${text.newPeriodBodyShort}`,
    html: lines.join("\n")
  };
}

/** Compose Telegram title/body/html for the period-end monthly recap. */
function buildMonthlySummaryContent(lang, stats, meta = {}) {
  const text = SUMMARY_TEXT[lang];
  const recipient = meta.recipient === "husband" || meta.recipient === "wife" ? meta.recipient : null;
  const { balances, ratios, patterns, comparison } = stats;
  const rangeText = `${formatDate(stats.periodStart)} – ${formatDate(stats.periodEnd)}`;

  const fixedNote = balances.unpaidFixedCount === 0
    ? text.fixedAllPaid
    : `${balances.unpaidFixedCount} ${text.fixedUnpaid}`;
  const netLabel = balances.netFromIncome >= 0 ? text.netSurplus : text.netDeficit;
  const netIcon = balances.netFromIncome >= 0 ? "💚" : "⚠️";
  const closing = balances.netFromIncome > 0
    ? text.closingSurplus
    : balances.netFromIncome === 0
      ? text.closingBalanced
      : text.closingDeficit;

  const lines = [
    `📊 <b>${escapeHtml(text.monthlyTitle)}</b>`,
    `<i>${escapeHtml(stats.title)} · ${escapeHtml(rangeText)}</i>`,
    "",
    `<b>${escapeHtml(text.cashflow)}</b>`,
    `• ${escapeHtml(text.income)}: <b>${escapeHtml(formatRupiah(balances.totalIncome))}</b>`,
    `• ${escapeHtml(text.fixed)}: ${escapeHtml(formatRupiah(balances.totalFixed))} <i>(${escapeHtml(fixedNote)})</i>`,
    `• ${escapeHtml(text.dailySalary)}: ${escapeHtml(formatRupiah(balances.totalDailySalary))}`,
    `${netIcon} <b>${escapeHtml(netLabel)}:</b> <b>${escapeHtml(formatRupiah(Math.abs(balances.netFromIncome)))}</b>`,
    `• ${escapeHtml(text.dailySavings)}: ${escapeHtml(formatRupiah(balances.totalDailySavings))} <i>(${escapeHtml(text.savingsNote)})</i>`
  ];

  if (balances.totalIncome > 0) {
    lines.push(
      "",
      `<b>${escapeHtml(text.ratios)}:</b> ${ratios.fixedPercent}% ${escapeHtml(text.fixed.toLowerCase())} · ${ratios.salaryDailyPercent}% ${escapeHtml(text.dailySalary.toLowerCase())} · ${ratios.savedPercent}% ${escapeHtml(text.savedRatio)}`
    );
  }

  if (comparison) {
    lines.push(
      "",
      `<b>${escapeHtml(text.vsLastPeriod)}</b> <i>(${escapeHtml(comparison.prevTitle)})</i>`,
      `• ${escapeHtml(text.dailySalary)}: ${escapeHtml(formatSignedRupiah(comparison.salaryDelta))}`,
      `• ${escapeHtml(text.dailySavings)}: ${escapeHtml(formatSignedRupiah(comparison.savingsDelta))}`
    );
  }

  lines.push("", `<b>${escapeHtml(text.patterns)}</b>`);
  if (patterns.count > 0) {
    lines.push(
      `• ${escapeHtml(text.avgPerDay)}: ${escapeHtml(formatRupiah(patterns.avgPerDay))}${escapeHtml(text.perDayUnit)}`,
      escapeHtml(spousePairLine(lang, recipient, patterns.husbandTotal, patterns.wifeTotal))
    );
    if (patterns.peakDay) {
      lines.push(
        `• ${escapeHtml(text.peakDay)}: ${escapeHtml(formatDate(patterns.peakDay.date))} (${escapeHtml(formatRupiah(patterns.peakDay.total))})`
      );
    }
    if (patterns.topMethod) {
      lines.push(
        `• ${escapeHtml(text.topMethod)}: ${escapeHtml(patterns.topMethod.method)} (${escapeHtml(formatRupiah(patterns.topMethod.total))})`
      );
    }
    if (patterns.topItems.length > 0) {
      lines.push("", `<b>${escapeHtml(text.topSpending)}</b>`);
      patterns.topItems.forEach((item, index) => {
        lines.push(
          `${index + 1}. ${escapeHtml(item.name)} — <b>${escapeHtml(formatRupiah(item.amount))}</b> <i>(${escapeHtml(personLabel(lang, item.person))})</i>`
        );
      });
    }
  } else {
    lines.push(`• ${escapeHtml(text.noDailySpending)}`);
  }

  lines.push(
    "",
    `<i>${escapeHtml(closing)}</i>`,
    "",
    footer(lang, { ...meta, system: true, createdAt: meta.createdAt || new Date().toISOString() })
  );

  return {
    title: `📊 ${text.monthlyTitle} · ${stats.title}`,
    body: `${netLabel}: ${formatRupiah(Math.abs(balances.netFromIncome))}`,
    html: lines.join("\n")
  };
}

module.exports = {
  SUMMARY_START_HOUR,
  SUMMARY_GRACE_END_HOUR,
  SUMMARY_TEXT,
  jakartaParts,
  shiftISODate,
  diffDays,
  previousPeriodId,
  periodIdForDate,
  latestPeriodIdForDate,
  newPeriodReminderDayKey,
  periodRangeForBudget,
  canMarkWifeFixedPaid,
  canCheckSummaryWindow,
  weeklyTargetDate,
  isWeeklyWindow,
  isMonthlyWindow,
  isBudgetWithoutDailyChanges,
  computeWeeklyStats,
  computeMonthlyStats,
  buildWeeklySummaryContent,
  buildMonthlySummaryContent,
  buildNewPeriodReminderContent
};
