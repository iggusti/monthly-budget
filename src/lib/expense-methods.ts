/**
 * Payment method presets.
 *
 * A stored method is a display label, optionally followed by a channel:
 * `"QRIS · BRI"`, `"Tarik tunai · BCA"`, or a legacy free-text value. The base
 * part is translated in the UI, so this module deals with raw labels only;
 * mapping a label back to its `qris` / `transfer` / `cash` value stays in
 * `ExpenseSection.svelte` where the translations live.
 */
import type { DailySectionKey } from "./types";

/** Bases that can carry a bank / e-wallet channel. */
export const CHANNEL_BASES = ["qris", "transfer", "cash"] as const;

export type MethodBase = (typeof CHANNEL_BASES)[number];

/** Bank accounts — also the only choices for a cash withdrawal. */
export const METHOD_CHANNELS_BANK: readonly string[] = [
  "BRI",
  "Bank Jago",
  "Allo Bank",
  "BSI",
  "SeaBank"
];

/** E-wallets, offered for QRIS and Transfer only. */
export const METHOD_CHANNELS_EWALLET: readonly string[] = [
  "ShopeePay",
  "GoPay",
  "Flip",
  "Dana",
  "LinkAja"
];

/** Selectable method bases paired with their i18n dictionary keys. */
export const METHOD_BASE_ITEMS: readonly { value: MethodBase; key: string }[] = [
  { value: "qris", key: "expense.methodQris" },
  { value: "transfer", key: "expense.methodTransfer" },
  { value: "cash", key: "expense.methodCash" }
];

/** Localised `{ value, label }` options for method base selects. */
export function methodBaseOptions(
  translate: (key: string) => string
): { value: MethodBase; label: string }[] {
  return METHOD_BASE_ITEMS.map((item) => ({ value: item.value, label: translate(item.key) }));
}

/** Everything offered for QRIS and Transfer: every bank plus every e-wallet. */
export const METHOD_CHANNELS_ALL: readonly string[] = [
  ...METHOD_CHANNELS_BANK,
  ...METHOD_CHANNELS_EWALLET
];

/** Separator between the base label and the channel. */
const SEPARATOR = "·";

/** True when `value` is one of the selectable method bases. */
export function isMethodBase(value: string): value is MethodBase {
  return (CHANNEL_BASES as readonly string[]).includes(value);
}

const METHOD_BASE_ALIASES: Record<string, MethodBase> = {
  qris: "qris",
  transfer: "transfer",
  cash: "cash",
  "cash withdrawal": "cash",
  "tarik tunai": "cash"
};

/** Resolve any localised or canonical base label back to its `MethodBase`, or `""`. */
export function methodBaseFromLabel(label: string | undefined): MethodBase | "" {
  const key = String(label ?? "").trim().toLowerCase();
  return METHOD_BASE_ALIASES[key] ?? "";
}

/** Banks / e-wallets valid for a given method base. */
export function channelsFor(base: string): readonly string[] {
  if (base === "cash") return METHOD_CHANNELS_BANK;
  if (isMethodBase(base)) return METHOD_CHANNELS_ALL;
  return [];
}

/** Split a stored method (`"QRIS · BRI"`) into its base label and channel. */
export function parseMethod(stored: string | undefined): { baseLabel: string; channel: string } {
  const [rawBase = "", rawChannel = ""] = String(stored ?? "").split(SEPARATOR);
  return { baseLabel: rawBase.trim(), channel: rawChannel.trim() };
}

/** Compose the value stored on an item from a base label and a channel. */
export function joinMethod(baseLabel: string, channel: string): string {
  const trimmedChannel = channel.trim();
  return trimmedChannel ? `${baseLabel} ${SEPARATOR} ${trimmedChannel}` : baseLabel;
}

/**
 * Payment method preselected for each daily-expense section. Shared by the
 * month page's editors and the dashboard quick-add sheet, so the same
 * destination always opens with the same bank in both places.
 */
export const DAILY_METHOD_DEFAULTS: Record<DailySectionKey, { base: MethodBase; channel: string }> = {
  husbandDailyFromSalary: { base: "qris", channel: "Bank Jago" },
  husbandDailyFromSavings: { base: "qris", channel: "Allo Bank" },
  wifeDailyFromSalary: { base: "qris", channel: "BSI" },
  wifeDailyFromSavings: { base: "qris", channel: "Bank Jago" }
};
