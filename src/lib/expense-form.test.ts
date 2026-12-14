import { describe, expect, it } from "vitest";
import {
  buildQuickDateOptions,
  formatAmountInput,
  formatFullDate,
  parseAmountInput,
  relativeDateLabel,
  resolvePeriodBounds
} from "./expense-form";

const copy = {
  noDate: "No date",
  today: "Today",
  yesterday: "1 day ago",
  daysAgo: (n: number) => `${n} days ago`
};

describe("amount input helpers", () => {
  it("formats digits with Indonesian separators and parses them back", () => {
    expect(formatAmountInput(1250000)).toBe("1.250.000");
    expect(formatAmountInput("Rp 25.000")).toBe("25.000");
    expect(formatAmountInput("")).toBe("");
    expect(parseAmountInput("1.250.000")).toBe(1_250_000);
    expect(parseAmountInput("")).toBe(0);
  });
});

describe("date form helpers", () => {
  it("formats relative labels and full dates", () => {
    const now = new Date(2026, 10, 10);
    expect(relativeDateLabel("2026-11-10", "en-US", copy, now)).toBe("Today");
    expect(relativeDateLabel("2026-11-09", "en-US", copy, now)).toBe("1 day ago");
    expect(relativeDateLabel("2026-11-07", "en-US", copy, now)).toBe("3 days ago");
    expect(relativeDateLabel(undefined, "en-US", copy, now)).toBe("No date");
    expect(formatFullDate("2026-11-10", "en-US")).toContain("2026");
  });

  it("resolves period bounds and quick-pick chips respecting custom ranges", () => {
    const now = new Date(2026, 10, 26);
    const bounds = resolvePeriodBounds("2026-11", "2026-11-25", "2026-12-24", now);
    expect(bounds.dateFloor).toBe("2026-11-25");
    expect(bounds.dateCeiling).toBe("2026-11-26");
    expect(bounds.isPastPeriod).toBe(false);

    const chips = buildQuickDateOptions("2026-11", bounds.periodRange, "en-US", copy, now);
    expect(chips.map((c) => c.value)).toEqual(["2026-11-26", "2026-11-25"]);
    expect(chips.map((c) => c.relative)).toEqual(["Today", "1 day ago"]);
  });
});
