import { methodBaseFromLabel, parseMethod } from "./expense-methods";

export type FilterPerson = "all" | "husband" | "wife";
export type FilterKind = "all" | "fixed" | "salary" | "savings";

export interface SearchFilters {
  person: FilterPerson;
  kind: FilterKind;
  method: string;
  channel: string;
  from: string;
  to: string;
}

export const EMPTY_FILTERS: SearchFilters = {
  person: "all",
  kind: "all",
  method: "",
  channel: "",
  from: "",
  to: ""
};

export function filtersActive(filters: SearchFilters): boolean {
  return (
    filters.person !== "all" ||
    filters.kind !== "all" ||
    filters.method !== "" ||
    filters.channel !== "" ||
    filters.from !== "" ||
    filters.to !== ""
  );
}

export function matchesQuery(name: string, method: string | undefined, query: string): boolean {
  if (!query.trim()) return true;
  const lowered = query.toLowerCase();
  return name.toLowerCase().includes(lowered) || (method ?? "").toLowerCase().includes(lowered);
}

export function sectionMatchesFilters(index: number, filters: SearchFilters): boolean {
  const person = index % 2 === 0 ? "husband" : "wife";
  if (filters.person !== "all" && filters.person !== person) return false;

  const kind = index < 4 ? "fixed" : index === 4 || index === 6 ? "salary" : "savings";
  if (index < 2 && filters.kind !== "all") return false;
  if (filters.kind !== "all" && filters.kind !== kind) return false;

  if (
    index < 4 &&
    (filters.method !== "" || filters.channel !== "" || filters.from !== "" || filters.to !== "")
  ) {
    return false;
  }
  return true;
}

export function itemMatchesFilters(
  item: { method?: string; date?: string },
  filters: SearchFilters
): boolean {
  const method = parseMethod(item.method);
  if (filters.method !== "") {
    const filterBase = methodBaseFromLabel(filters.method);
    const itemBase = methodBaseFromLabel(method.baseLabel);
    if (filterBase ? itemBase !== filterBase : method.baseLabel !== filters.method) return false;
  }
  if (filters.channel !== "" && method.channel !== filters.channel) return false;
  if (filters.from && (!item.date || item.date < filters.from)) return false;
  if (filters.to && (!item.date || item.date > filters.to)) return false;
  return true;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Split `name` into plain and matched runs so templates never need `{@html}`. */
export function highlightSegments(name: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed) return name ? [{ text: name, match: false }] : [];
  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, "gi");
  return name
    .split(regex)
    .map((part, index) => ({ text: part, match: index % 2 === 1 }))
    .filter((segment) => segment.text.length > 0);
}

export function highlightText(name: string, query: string): string {
  return highlightSegments(name, query)
    .map((segment) =>
      segment.match ? `<mark>${escapeHtml(segment.text)}</mark>` : escapeHtml(segment.text)
    )
    .join("");
}
