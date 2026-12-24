/**
 * Budget data model.
 *
 * The structure mirrors the "Budgeting Bulanan" spreadsheet and is split into
 * exactly the inputs the family needs:
 *
 *  1. Husband income              -> husbandIncome
 *  2. Wife income                 -> wifeIncome
 *  3. Husband fixed expenses      -> husbandFixed[]
 *  4. Wife fixed expenses         -> wifeFixed[]
 *  5. Husband daily expenses      -> husbandDailyFromSalary[]  (from salary)
 *  6. Husband daily expenses      -> husbandDailyFromSavings[] (from savings)
 *  7. Wife daily expenses         -> wifeDailyFromSalary[]     (from salary)
 *  8. Wife daily expenses         -> wifeDailyFromSavings[]    (from savings)
 *
 * Every entry is editable and removable from the UI. All amounts are whole
 * Indonesian Rupiah (IDR) numbers without separators.
 *
 * The transfer that keeps both spouses' post-fixed balances equal is derived
 * automatically (see computeTotals.equalSplitTransfer) — it is never stored.
 */

import expenseSections from "../../shared/expense-sections.json";

/** A single fixed expense line (name + amount). */
export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  /** True when this fixed expense has been settled (checked off). */
  checked?: boolean;
  /** ISO timestamp when this line was first created (set by the app). */
  createdAt?: string;
  /** ISO timestamp of the last edit to this line (set by the app). */
  updatedAt?: string;
}

/**
 * A single daily expense line. In addition to name and amount it records the
 * payment method (cash, transfer, QRIS, a specific bank, ...) exactly like the
 * spreadsheet.
 */
export interface DailyExpense {
  id: string;
  name: string;
  amount: number;
  method: string;
  /**
   * Date the expense happened, formatted `YYYY-MM-DD` (local calendar day).
   * Optional: entries created before the date field existed have no value.
   */
  date?: string;
  /** ISO timestamp when this line was first created (set by the app). */
  createdAt?: string;
  /** ISO timestamp of the last edit to this line (set by the app). */
  updatedAt?: string;
}

/** Keys of the four daily-expense buckets a budget holds. */
export type DailySectionKey =
  | "husbandDailyFromSalary"
  | "husbandDailyFromSavings"
  | "wifeDailyFromSalary"
  | "wifeDailyFromSavings";

/** The eight budget sections in page order (index 0 is section 1). */
export const BUDGET_SECTION_KEYS = [
  "husbandIncome",
  "wifeIncome",
  "husbandFixed",
  "wifeFixed",
  "husbandDailyFromSalary",
  "husbandDailyFromSavings",
  "wifeDailyFromSalary",
  "wifeDailyFromSavings"
] as const;

/** Expense buckets only (the two income fields are plain numbers). */
export type ExpenseSectionKey = Exclude<
  (typeof BUDGET_SECTION_KEYS)[number],
  "husbandIncome" | "wifeIncome"
>;

/** The same six buckets, in the same order, are used by the Telegram sender. */
const TIMESTAMPED_EXPENSE_KEYS = expenseSections.map(
  (section) => section.key
) as ExpenseSectionKey[];

/**
 * Generic editable line item used by the reusable expense list component.
 * Fixed expenses use `name`; daily expenses also carry an optional `method`.
 */
export interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
  method?: string;
  /** Date the expense happened, formatted `YYYY-MM-DD`. Daily expenses only. */
  date?: string;
  /** True when a fixed expense has been settled (checked off). */
  checked?: boolean;
  /** ISO timestamp when this line was first created (set by the app). */
  createdAt?: string;
  /** ISO timestamp of the last edit to this line (set by the app). */
  updatedAt?: string;
}

/** Complete budget for one budget period (for example "25 January - 24 February 2026"). */
export interface MonthBudget {
  /** Document id, formatted as `YYYY-MM` (the month the period starts in). */
  id: string;
  /** Human readable title, for example "January 2026". */
  title: string;
  /** Budget period label, for example "25 January - 24 February 2026". */
  period: string;
  /** Optional period start date, formatted `YYYY-MM-DD`. */
  periodStart?: string;
  /** Optional period end date, formatted `YYYY-MM-DD`. */
  periodEnd?: string;

  // ── Income ────────────────────────────────────────────────────────────────
  husbandIncome: number;
  wifeIncome: number;

  // ── Fixed expenses ──────────────────────────────────────────────────────────
  husbandFixed: FixedExpense[];
  wifeFixed: FixedExpense[];

  // ── Daily expenses ──────────────────────────────────────────────────────────
  husbandDailyFromSalary: DailyExpense[];
  husbandDailyFromSavings: DailyExpense[];
  wifeDailyFromSalary: DailyExpense[];
  wifeDailyFromSavings: DailyExpense[];

  /**
   * True once the equal-split transfer (Wife → Husband) has actually landed in
   * the husband's account. At the start of a period (25th of the previous month)
   * the wife has not been paid yet — her salary arrives on the 1st — so the
   * husband's daily-from-salary plan is held back by the pending transfer until
   * this flag is set. Only meaningful when `equalSplitTransfer` is negative.
   */
  transferReceived?: boolean;

  locked?: boolean;

  updatedAt?: string;

  /**
   * Firebase anonymous uid of the device that wrote this document last.
   * The push-notification function uses it to skip the editor's own devices.
   */
  lastEditBy?: string | null;
}

/**
 * Field names used before the per-spouse split. Old documents may still carry
 * them; `normalizeBudget()` migrates them for the husband's buckets.
 */
interface LegacyMonthFields {
  dailyFromSalary?: DailyExpense[];
  dailyFromSavings?: DailyExpense[];
}

/** Aggregated numbers derived from a {@link MonthBudget}. */
export interface MonthTotals {
  husbandFixedTotal: number;
  wifeFixedTotal: number;
  husbandDailyFromSalaryTotal: number;
  husbandDailyFromSavingsTotal: number;
  wifeDailyFromSalaryTotal: number;
  wifeDailyFromSavingsTotal: number;
  totalIncome: number;
  /** Only fixed expenses (husband fixed + wife fixed). */
  totalFixedExpenses: number;
  /** Total income minus total fixed expenses. */
  balanceAfterFixed: number;
  /** Percentage of income used by fixed expenses (0-100+). */
  usedPercentFixed: number;
  /**
   * Amount the husband must transfer to the wife (positive) — or the wife to
   * the husband (negative) — so both hold an equal amount after each pays
   * their own fixed expenses.
   */
  equalSplitTransfer: number;
  /** The equal amount each spouse would hold after the split transfer. */
  equalSplitAmount: number;
}

/** Create an empty budget for the given month id (`YYYY-MM`). */
export function createEmptyBudget(id: string): MonthBudget {
  const [year, month] = id.split("-").map(Number);
  const start = new Date(year, (month || 1) - 1, 25);
  const end = new Date(year, month || 1, 24);

  return {
    id,
    // Title reflects the END month of the period (e.g. 2026-10 = "November 2026"
    // because the period runs 25 Oct – 24 Nov).
    title: `${end.toLocaleString("en-US", { month: "long" })} ${end.getFullYear()}`,
    period: `${formatDay(start)} - ${formatDay(end)}`,
    periodStart: toISODate(start),
    periodEnd: toISODate(end),
    husbandIncome: 0,
    wifeIncome: 0,
    husbandFixed: [],
    wifeFixed: [],
    husbandDailyFromSalary: [],
    husbandDailyFromSavings: [],
    wifeDailyFromSalary: [],
    wifeDailyFromSavings: [],
    transferReceived: false
  };
}

/**
 * Build a fresh period from the previous one: fixed expenses are copied but
 * unchecked, income is kept, and the routine sadaqah opens the husband's
 * salary bucket. The sadaqah amount follows the previous period's Sedekah
 * Jariyah entry when present, otherwise it falls back to Rp 30.000.
 * Shared by the dashboard's month-card creation and by the quick-add dialog
 * when the active period does not exist yet.
 */
export function createBudgetFromPrevious(id: string, prev: MonthBudget): MonthBudget {
  const budget = createEmptyBudget(id);
  const carryHusband = prev.husbandFixed ?? [];
  const carryWife = prev.wifeFixed ?? [];
  if (carryHusband.length > 0 || carryWife.length > 0) {
    const newId = () => makeId();
    budget.husbandFixed = carryHusband.map(({ createdAt: _c, updatedAt: _u, ...i }: FixedExpense) => ({ ...i, id: newId(), checked: false }));
    budget.wifeFixed = carryWife.map(({ createdAt: _c, updatedAt: _u, ...i }: FixedExpense) => ({ ...i, id: newId(), checked: false }));
  }
  if ((prev.husbandIncome ?? 0) > 0) budget.husbandIncome = prev.husbandIncome;
  if ((prev.wifeIncome ?? 0) > 0) budget.wifeIncome = prev.wifeIncome;

  const prevSadaqah = (prev.husbandDailyFromSalary ?? []).find((item) => {
    const name = String(item.name ?? "").trim().toLowerCase();
    return name === "sedekah jariyah";
  });
  const prevAmount = Number(prevSadaqah?.amount);
  const sadaqahAmount = Number.isFinite(prevAmount) && prevSadaqah ? Math.max(0, Math.round(prevAmount)) : 30000;

  budget.husbandDailyFromSalary = [
    { id: makeId(), name: "Sedekah Jariyah", amount: sadaqahAmount, method: "Auto Donate" }
  ];
  return budget;
}

function formatDay(date: Date): string {
  return `${date.getDate()} ${date.toLocaleString("en-US", { month: "long" })}`;
}

/**
 * Build the human-readable period label from two `YYYY-MM-DD` dates, e.g.
 * "25 Jan - 24 Feb 2026". Returns an empty string when a date is missing.
 */
export function formatPeriod(
  startISO: string | undefined,
  endISO: string | undefined,
  locale = "en-US"
): string {
  const start = parseISODate(startISO);
  const end = parseISODate(endISO);
  if (!start || !end) return "";

  const startText = start.toLocaleDateString(locale, { day: "numeric", month: "short" });
  const endText = end.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  return `${startText} - ${endText}`;
}

/**
 * Editable fields only, so backfilling timestamps never looks like an edit.
 * Daily rows have no payment-status concept, matching `sameItem()` in the
 * notification sender.
 */
function expenseFingerprint(item: Record<string, unknown>, includeStatus = true): string {
  return JSON.stringify({
    name: String(item.name ?? ""),
    amount: Number(item.amount) || 0,
    method: String(item.method ?? ""),
    date: String(item.date ?? ""),
    checked: includeStatus ? Boolean(item.checked) : false
  });
}

/**
 * Stamp every expense line with `createdAt`/`updatedAt` before it is written.
 *
 * The editor rebuilds line objects without these fields, so the previous
 * document is the source of truth for `createdAt`. A line is considered
 * updated only when one of its editable fields changed; legacy lines without
 * timestamps are backfilled without being marked as newly edited.
 */
export function withExpenseTimestamps(
  before: MonthBudget | null | undefined,
  after: MonthBudget,
  now: Date = new Date()
): MonthBudget {
  const stamp = now.toISOString();
  const result: MonthBudget = { ...after };
  const target = result as unknown as Record<string, unknown>;
  const previousIds = new Map<string, Record<string, unknown>>();

  for (const key of TIMESTAMPED_EXPENSE_KEYS) {
    const items = (before?.[key] ?? []) as unknown as Record<string, unknown>[];
    for (const item of items) previousIds.set(String(item.id), item);
  }

  for (const key of TIMESTAMPED_EXPENSE_KEYS) {
    const previousItems = (before?.[key] ?? []) as unknown as Record<string, unknown>[];
    const previousById = new Map(
      previousItems.map((item) => [String(item.id), item as Record<string, unknown>])
    );

    target[key] = ((after[key] ?? []) as unknown as Record<string, unknown>[]).map((item) => {
      const id = String(item.id);
      const sameSection = previousById.get(id);
      const moved = !sameSection ? previousIds.get(id) : undefined;
      const previous = sameSection ?? moved;
      const createdAt = previous
        ? String(previous.createdAt ?? item.createdAt ?? stamp)
        : String(item.createdAt ?? stamp);
      // A drag-move lands in a different bucket: keep the original creation
      // time but count the move as an update.
      const includeStatus = !key.includes("Daily");
      const changed = sameSection
        ? expenseFingerprint(item, includeStatus) !== expenseFingerprint(sameSection, includeStatus)
        : Boolean(moved);
      const updatedAt = changed
        ? stamp
        : String(item.updatedAt ?? previous?.updatedAt ?? createdAt);
      return { ...item, createdAt, updatedAt };
    });
  }

  return result;
}

/** Sum a list of items that all carry an `amount`. */
export function sumAmount(items: { amount: number }[] | undefined): number {
  if (!items) return 0;
  return items.reduce((total, item) => total + (Number(item.amount) || 0), 0);
}

/** Normalise a budget coming from Firestore so every field is present. */
export function normalizeBudget(id: string, raw: Partial<MonthBudget> | undefined): MonthBudget {
  const base = createEmptyBudget(id);
  if (!raw) return base;

  const legacy = raw as Partial<MonthBudget> & LegacyMonthFields;

  return {
    ...base,
    ...raw,
    id,
    title: raw.title ?? base.title,
    period: raw.period ?? base.period,
    periodStart: raw.periodStart ?? base.periodStart,
    periodEnd: raw.periodEnd ?? base.periodEnd,
    husbandIncome: Number(raw.husbandIncome) || 0,
    wifeIncome: Number(raw.wifeIncome) || 0,
    husbandFixed: raw.husbandFixed ?? [],
    wifeFixed: raw.wifeFixed ?? [],
    husbandDailyFromSalary: raw.husbandDailyFromSalary ?? legacy.dailyFromSalary ?? [],
    husbandDailyFromSavings: raw.husbandDailyFromSavings ?? legacy.dailyFromSavings ?? [],
    wifeDailyFromSalary: raw.wifeDailyFromSalary ?? [],
    wifeDailyFromSavings: raw.wifeDailyFromSavings ?? [],
    transferReceived: raw.transferReceived ?? false
  };
}

/** Compute every derived total for a budget. */
export function computeTotals(budget: MonthBudget): MonthTotals {
  const husbandFixedTotal = sumAmount(budget.husbandFixed);
  const wifeFixedTotal = sumAmount(budget.wifeFixed);
  const husbandDailyFromSalaryTotal = sumAmount(budget.husbandDailyFromSalary);
  const husbandDailyFromSavingsTotal = sumAmount(budget.husbandDailyFromSavings);
  const wifeDailyFromSalaryTotal = sumAmount(budget.wifeDailyFromSalary);
  const wifeDailyFromSavingsTotal = sumAmount(budget.wifeDailyFromSavings);

  const totalIncome = budget.husbandIncome + budget.wifeIncome;
  const totalFixedExpenses = husbandFixedTotal + wifeFixedTotal;

  // Amount each holds after paying their own fixed expenses.
  const husbandAfterFixed = budget.husbandIncome - husbandFixedTotal;
  const wifeAfterFixed = budget.wifeIncome - wifeFixedTotal;
  // Transfer so both equal: (difference) / 2. Positive => husband -> wife.
  const equalSplitTransfer = (husbandAfterFixed - wifeAfterFixed) / 2;
  const equalSplitAmount = husbandAfterFixed - equalSplitTransfer;

  return {
    husbandFixedTotal,
    wifeFixedTotal,
    husbandDailyFromSalaryTotal,
    husbandDailyFromSavingsTotal,
    wifeDailyFromSalaryTotal,
    wifeDailyFromSavingsTotal,
    totalIncome,
    totalFixedExpenses,
    balanceAfterFixed: totalIncome - totalFixedExpenses,
    usedPercentFixed: totalIncome > 0 ? Math.round((totalFixedExpenses / totalIncome) * 100) : 0,
    equalSplitTransfer,
    equalSplitAmount
  };
}

/** Total expenses for a period: fixed + daily from salary + daily from savings. */
export function totalExpenses(totals: MonthTotals): number {
  return (
    totals.totalFixedExpenses +
    totals.husbandDailyFromSalaryTotal +
    totals.husbandDailyFromSavingsTotal +
    totals.wifeDailyFromSalaryTotal +
    totals.wifeDailyFromSavingsTotal
  );
}

/** Format a number as Indonesian Rupiah. */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);
}

/** Generate a reasonably unique id for a new line item. */
export function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// ── Expense date helpers ────────────────────────────────────────────────────

/** Today's local calendar day as `YYYY-MM-DD`. */
export function todayISO(): string {
  return toISODate(new Date());
}

/** Format a Date as a local `YYYY-MM-DD` string (no timezone drift). */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` string into a Date at local midnight, or null. */
export function parseISODate(value: string | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Whole days between two calendar days (b - a), ignoring time of day. */
export function daysBetween(a: Date, b: Date): number {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const aMidnight = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const bMidnight = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((bMidnight - aMidnight) / MS_PER_DAY);
}

/** All month ids for a given year, formatted `YYYY-MM`. */
export function monthsOfYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}
