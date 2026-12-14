<script module lang="ts">
  /** Minimal shape of a draggable item (matches the app's ExpenseItem). */
  type DragItem = {
    id: string;
    name: string;
    amount: number;
    method?: string;
    date?: string;
    checked?: boolean;
    createdAt?: string;
    updatedAt?: string;
  };

  /** A registered section, used as a drag & drop target. */
  interface SectionEntry {
    key: string;
    group: string | undefined;
    rootEl: HTMLElement | null;
    readOnly: boolean;
    onExternalDrop?: (item: DragItem, fromKey: string) => void;
  }

  /**
   * Shared drag & drop state across all ExpenseSection instances.
   * Items may only be dropped into another section in the SAME drag group
   * (e.g. fixed ↔ fixed, husband salary ↔ husband savings, ...).
   */
  const sectionRegistry = new Map<string, SectionEntry>();

  const dragState: {
    active: boolean;
    picked: boolean;
    item: DragItem | null;
    fromKey: string | null;
    group: string | undefined | null;
    startX: number;
    startY: number;
    ghostEl: HTMLElement | null;
    sourceRowEl: HTMLElement | null;
  } = {
    active: false,
    picked: false,
    item: null,
    fromKey: null,
    group: null,
    startX: 0,
    startY: 0,
    ghostEl: null,
    sourceRowEl: null
  };

  let docListenersAttached = false;

  function attachGlobalListeners() {
    if (docListenersAttached) return;
    docListenersAttached = true;
    document.addEventListener("pointermove", onPointerMove, { passive: false });
    document.addEventListener("pointerup", onPointerUp);
    document.addEventListener("pointercancel", cleanupDrag);
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragState.active) return;
    const x = e.clientX;
    const y = e.clientY;
    if (!dragState.picked) {
      const dx = x - dragState.startX;
      const dy = y - dragState.startY;
      if (Math.hypot(dx, dy) < 10) return; // threshold before "picking" up
      dragState.picked = true;
      createGhost();
    }
    if (dragState.ghostEl) {
      dragState.ghostEl.style.left = `${x}px`;
      dragState.ghostEl.style.top = `${y}px`;
    }
    updateHighlights(x, y);
  }

  function onPointerUp(e: PointerEvent) {
    if (!dragState.active) return;
    if (dragState.picked) tryDrop(e.clientX, e.clientY);
    cleanupDrag();
  }

  function createGhost() {
    if (!dragState.sourceRowEl) return;
    const ghost = dragState.sourceRowEl.cloneNode(true) as HTMLElement;
    ghost.classList.add("drag-ghost");
    ghost.style.position = "fixed";
    ghost.style.left = `${dragState.startX}px`;
    ghost.style.top = `${dragState.startY}px`;
    ghost.style.pointerEvents = "none";
    ghost.style.width = `${dragState.sourceRowEl.offsetWidth}px`;
    document.body.appendChild(ghost);
    dragState.ghostEl = ghost;
    document.body.classList.add("drag-in-progress");
  }

  function updateHighlights(x: number, y: number) {
    clearHighlights();
    const root = sectionAtPoint(x, y);
    if (!root) return;
    const key = root.dataset.sectionKey;
    const target = key ? sectionRegistry.get(key) : undefined;
    if (target && !target.readOnly && target.group === dragState.group && target.key !== dragState.fromKey) {
      root.classList.add("is-drop-target");
    }
  }

  function clearHighlights() {
    sectionRegistry.forEach((entry) => entry.rootEl?.classList.remove("is-drop-target"));
  }

  function sectionAtPoint(x: number, y: number): HTMLElement | null {
    const el = document.elementFromPoint(x, y);
    return el ? (el.closest("[data-section-key]") as HTMLElement | null) : null;
  }

  function tryDrop(x: number, y: number) {
    const root = sectionAtPoint(x, y);
    if (!root) return;
    const key = root.dataset.sectionKey;
    const target = key ? sectionRegistry.get(key) : undefined;
    if (
      target &&
      !target.readOnly &&
      target.group === dragState.group &&
      target.key !== dragState.fromKey &&
      target.onExternalDrop &&
      dragState.item &&
      dragState.fromKey
    ) {
      target.onExternalDrop({ ...dragState.item }, dragState.fromKey);
    }
  }

  function cleanupDrag() {
    dragState.active = false;
    dragState.picked = false;
    dragState.ghostEl?.remove();
    dragState.ghostEl = null;
    dragState.sourceRowEl = null;
    clearHighlights();
    document.body.classList.remove("drag-in-progress");
  }

  function beginSectionDrag(
    e: PointerEvent,
    item: DragItem,
    key: string | undefined,
    group: string | undefined,
    rowEl: HTMLElement
  ) {
    if (!key || !group) return;
    if ((e.target as HTMLElement).closest("button, input, select, a, label.check")) return;
    dragState.active = true;
    dragState.picked = false;
    dragState.item = item;
    dragState.fromKey = key;
    dragState.group = group;
    dragState.startX = e.clientX;
    dragState.startY = e.clientY;
    dragState.sourceRowEl = rowEl;
    attachGlobalListeners();
    e.preventDefault();
  }

  function registerSection(
    key: string | undefined,
    group: string | undefined,
    rootEl: HTMLElement | null,
    readOnly: boolean,
    onExternalDrop?: (item: DragItem, fromKey: string) => void
  ) {
    if (!key) return;
    sectionRegistry.set(key, { key, group, rootEl, readOnly, onExternalDrop });
  }

  function unregisterSection(key: string | undefined) {
    if (key) sectionRegistry.delete(key);
  }
</script>

<script lang="ts">
  import { slide } from "svelte/transition";
  import { MOTION, motionFade } from "#lib/motion";
  import {
    formatCurrency,
    makeId,
    todayISO,
    toISODate,
    parseISODate,
    daysBetween,
    type ExpenseItem
  } from "#lib/types";
  import {
    isDateWithin,
    periodDateCeiling,
    periodDateRange,
    periodQuickDates
  } from "#lib/period";
  import { t, lang } from "#lib/i18n.svelte";
  import {
    allExpensesChecked,
    justCheckedAll,
    showsViewMoreToggle,
    visibleExpenseItems
  } from "#lib/expense-list";
  import {
    channelsFor,
    isMethodBase,
    joinMethod,
    methodBaseFromLabel,
    parseMethod
  } from "#lib/expense-methods";
  import { matchesQuery } from "#lib/search";
  import BadgeIcon from "./BadgeIcon.svelte";
  import ExpenseEditor, { type DateOption, type MoveTarget } from "./ExpenseEditor.svelte";
  import ExpenseItemRow from "./ExpenseItemRow.svelte";
  import { toastAction, toastError, toastSuccess } from "#lib/toast.svelte";

  interface Props {
    /** Section title, e.g. "Husband Fixed Expenses". */
    title: string;
    /** Optional DOM id used as an in-page navigation anchor. */
    sectionId?: string;
    /** Short badge glyph shown in the section header. */
    badge?: string;
    /** Optional SVG icon name for the badge (income | fixed | wallet | savings). */
    icon?: string;
    /** Colour variant: blue | rose | gold | teal. */
    tone?: "blue" | "rose" | "gold" | "teal";
    /** Field label for the item name input. */
    nameLabel?: string;
    /** Field label for the amount input. */
    amountLabel?: string;
    /** When true each row also captures a payment method. */
    withMethod?: boolean;
    /**
     * Method preselected when adding an entry, e.g.
     * `{ base: "qris", channel: "Bank Jago" }`. Falls back to QRIS.
     */
    methodDefault?: { base: string; channel: string };
    /** When true each row also captures the date the expense happened. */
    withDate?: boolean;
    /** Period id (`YYYY-MM`) used to keep custom dates inside this cycle. */
    periodId?: string;
    /** Optional overridden period start (`YYYY-MM-DD`). */
    periodStart?: string;
    /** Optional overridden period end (`YYYY-MM-DD`). */
    periodEnd?: string;
    /** Overrides the checkbox footer's sub-line (e.g. while checks are locked). */
    footerSub?: string;
    /** Full explanation for `footerSub`, shown as a tooltip. */
    footerSubTitle?: string;
    /** When true each row shows a checkbox and the footer shows remaining total. */
    checkboxable?: boolean;
    /** Keeps checkboxes visible but disabled (e.g. until a period's 1st day). */
    checkboxesDisabled?: boolean;
    /** When true, only the most recent items are shown with a view more/less toggle. */
    collapsible?: boolean;
    /** Number of items shown when collapsed (default 8). */
    collapseLimit?: number;
    /** Current items. */
    items: ExpenseItem[];
    /** Render a footer with the section total. */
    footerLabel?: string;
    /** Optional trailing footer value (e.g. a balance). */
    footerValue?: number;
    /** Optional extra note row under the footer (label + value), e.g. remaining money. */
    footerNote?: { label: string; value: number };
    /** Optional daily pace hint displayed next to/below the remaining note. */
    footerPace?: { label: string; overspent?: boolean } | null;
    /** Optional plan/budget cap note row, e.g. the maximal planned budget. */
    footerPlan?: {
      label: string;
      value: number;
      /** Optional toggle shown on the plan row (e.g. "transfer received"). */
      toggle?: { checked: boolean; label: string; hint?: string; onChange: (checked: boolean) => void };
    };
    /**
     * Called with the updated list whenever the user changes anything.
     *
     * May return the write's promise; the editor reports add/edit/delete with
     * a toast once it settles (`false` means the save failed).
     */
    onChange: (items: ExpenseItem[]) => unknown;
    /** Optional conflict-safe mutator applied against the latest server list. */
    onMutate?: (mutator: (current: ExpenseItem[]) => ExpenseItem[]) => Promise<boolean>;
    /** Unique key identifying this section's budget array (used for drag & drop). */
    sectionKey?: string;
    /** Drag group name — items can only be dropped into sections with the same group. */
    dragGroup?: string;
    /** Called when an item from another (same-group) section is dropped here. */
    onExternalDrop?: (item: ExpenseItem, fromKey: string) => void;
    /** Accessible move destinations (keyboard/mobile alternative to drag & drop). */
    moveTargets?: { label: string; onMove: (item: ExpenseItem) => Promise<boolean> | boolean | void }[];
    /** Optional index (0–7) used for search filtering; maps to section 1–8. */
    sectionIndex?: number;
    /** When set, item names containing this query will be highlighted. */
    highlightedQuery?: string;
    /** When true, ask for confirmation before adding, editing, or deleting. */
    confirmChanges?: boolean;
    /** When true, rows do not slide right on hover (used by the income sections). */
    noRowShift?: boolean;
    /** When true, only editing the single item is allowed (no add/delete buttons). */
    singleEntry?: boolean;
    /** When true, the section is view-only: no add, edit, delete, check or drag. */
    readOnly?: boolean;
    /** Optional toast shown when an update checks every item in the section. */
    allCheckedToast?: string;
  }

  let {
    title,
    sectionId,
    badge = "•",
    icon,
    tone = "gold",
    nameLabel,
    amountLabel,
    withMethod = false,
    methodDefault,
    withDate = false,
    periodId,
    periodStart,
    periodEnd,
    footerSub,
    footerSubTitle,
    checkboxable = false,
    checkboxesDisabled = false,
    collapsible = false,
    collapseLimit = 8,
    items,
    footerLabel,
    footerValue,
    footerNote,
    footerPace = null,
    footerPlan,
    onChange,
    onMutate,
    sectionKey,
    dragGroup,
    onExternalDrop,
    moveTargets = [],
    highlightedQuery = "",
    confirmChanges = false,
    noRowShift = false,
    singleEntry = false,
    readOnly = false,
    allCheckedToast
  }: Props = $props();

  const nameText = $derived(nameLabel ?? t("expense.nameLabel"));
  const amountText = $derived(amountLabel ?? t("expense.amountLabel"));

  // ── Date helpers ──────────────────────────────────────────────────────────

  function dateLocale(): string {
    return lang.value === "id" ? "id-ID" : "en-US";
  }

  function formatFullDate(value: string | undefined): string {
    const date = parseISODate(value);
    if (!date) return "";
    return date.toLocaleDateString(dateLocale(), {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function shortDate(value: string): string {
    const date = parseISODate(value);
    if (!date) return value;
    return date.toLocaleDateString(dateLocale(), { day: "numeric", month: "short" });
  }

  function relativeLabel(value: string | undefined): string {
    const date = parseISODate(value);
    if (!date) return t("expense.noDate");
    const diff = daysBetween(date, new Date());
    if (diff === 0) return t("expense.dateToday");
    if (diff === 1) return t("expense.dateYesterday");
    if (diff > 1) return t("expense.daysAgo", { n: diff });
    return formatFullDate(value);
  }

  const periodRange = $derived(
    periodStart && periodEnd
      ? { start: periodStart, end: periodEnd }
      : periodId
        ? periodDateRange(periodId)
        : null
  );
  const today = $derived(todayISO());
  const dateFloor = $derived(periodRange?.start ?? toISODate(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 3)));
  const dateCeiling = $derived(
    periodRange && periodId
      ? periodDateCeiling(periodId, new Date(), periodRange)
      : periodId
        ? periodDateCeiling(periodId)
        : today
  );
  const isPastPeriod = $derived(periodRange ? periodRange.end < today : false);

  const quickDates = $derived(
    periodRange && periodId
      ? periodQuickDates(periodId, new Date(), 4, periodRange)
      : periodId
        ? periodQuickDates(periodId)
        : []
  );
  const dateOptions = $derived.by<DateOption[]>(() =>
    quickDates.map((value, offset) => ({
      value,
      relative: offset === 0
        ? t("expense.dateToday")
        : offset === 1
          ? t("expense.dateYesterday")
          : t("expense.daysAgo", { n: offset }),
      detail: formatFullDate(value)
    }))
  );

  const todayValue = $derived(dateOptions[0]?.value ?? todayISO());

  function pickDate(value: string) {
    draft.date = value;
  }

  function dateBadgeLabel(value: string | undefined): string {
    if (!value) return t("expense.noDate");
    return isPastPeriod ? shortDate(value) : relativeLabel(value);
  }

  function dateSummary(value: string | undefined): string {
    if (!value) return t("expense.noDate");
    const relative = isPastPeriod ? formatFullDate(value) : relativeLabel(value);
    const full = formatFullDate(value);
    return relative === full ? relative : `${relative} · ${full}`;
  }

  // ── Amount input: thousands-separated text, digits only ───────────────────

  function formatAmountInput(value: number | string): string {
    const digits = String(value ?? "").replace(/\D/g, "");
    if (!digits) return "";
    return Number(digits).toLocaleString("id-ID");
  }

  function parseAmountInput(value: string): number {
    const digits = String(value ?? "").replace(/\D/g, "");
    return digits ? Number(digits) : 0;
  }

  let amountInput = $state("");

  function onAmountInput(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    amountInput = formatAmountInput(input.value);
    draft.amount = parseAmountInput(amountInput);
    input.value = amountInput;
  }

  // ── Payment method: preset base + optional bank / e-wallet ────────────────

  const methodBaseOptions = $derived([
    { value: "qris", label: t("expense.methodQris") },
    { value: "transfer", label: t("expense.methodTransfer") },
    { value: "cash", label: t("expense.methodCash") }
  ]);

  let methodBase = $state("");
  let methodChannel = $state("");
  let methodLegacy = $state("");

  const methodChannelOptions = $derived(channelsFor(methodBase));
  const channelLabel = $derived(
    methodBase === "cash" ? t("expense.methodChannelBank") : t("expense.methodChannel")
  );
  const needsChannel = $derived(isMethodBase(methodBase));

  function onMethodBaseChange() {
    methodLegacy = "";
    if (!channelsFor(methodBase).includes(methodChannel)) methodChannel = "";
  }

  function composeMethod(): string {
    const base = methodBaseOptions.find((option) => option.value === methodBase)?.label ?? "";
    if (!base) return methodLegacy;
    const channel = channelsFor(methodBase).includes(methodChannel) ? methodChannel : "";
    return joinMethod(base, channel);
  }

  let adding = $state(false);
  let editingId = $state<string | null>(null);
  let saving = $state(false);
  let showAll = $state(false);
  let confirmDeleteId = $state<string | null>(null);
  let pendingChange = $state<{ run: () => Promise<boolean> } | null>(null);
  let rootEl = $state<HTMLElement | null>(null);

  $effect(() => {
    if (sectionKey) {
      registerSection(sectionKey, dragGroup, rootEl, readOnly, onExternalDrop);
      return () => unregisterSection(sectionKey);
    }
  });

  $effect(() => {
    if (!readOnly) return;
    adding = false;
    editingId = null;
    pendingChange = null;
    confirmDeleteId = null;
  });

  $effect(() => {
    if (editingId !== null && !items.some((item) => item.id === editingId)) {
      editingId = null;
    }
    if (confirmDeleteId !== null && !items.some((item) => item.id === confirmDeleteId)) {
      confirmDeleteId = null;
    }
  });

  function onRowPointerDown(e: PointerEvent, item: ExpenseItem) {
    if (readOnly || saving) return;
    if (!(e.target as HTMLElement).closest(".drag-handle")) return;
    if (!rootEl) return;
    const rowEl = e.currentTarget as HTMLElement;
    beginSectionDrag(e, item, sectionKey, dragGroup, rowEl);
  }

  let draft = $state<ExpenseItem>({ id: "", name: "", amount: 0, method: "", date: "" });

  const hasName = $derived(draft.name.trim().length > 0);
  const hasAmount = $derived(Number(draft.amount) > 0);
  const canCommit = $derived(hasName && hasAmount);

  const total = $derived(items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
  const checkedTotal = $derived(
    items.reduce((sum, item) => sum + (item.checked ? Number(item.amount) || 0 : 0), 0)
  );
  const remaining = $derived(total - checkedTotal);

  const orderedItems = $derived.by(() => {
    if (checkboxable) {
      return [...items].sort((a, b) => Number(a.checked ?? false) - Number(b.checked ?? false));
    }
    if (withDate) {
      return [...items].sort((a, b) => {
        const da = a.date || "";
        const db = b.date || "";
        if (da === db) return 0;
        if (!da) return -1;
        if (!db) return 1;
        return da.localeCompare(db);
      });
    }
    return items;
  });

  const searchActive = $derived(highlightedQuery.trim() !== "");

  const allChecked = $derived(
    !searchActive && allExpensesChecked(items, checkboxable)
  );

  function computeVisible(): ExpenseItem[] {
    if (searchActive) {
      return orderedItems.filter((item) => matchesQuery(item.name, item.method, highlightedQuery));
    }
    return visibleExpenseItems(orderedItems, {
      collapsible,
      showAll,
      collapseLimit,
      allChecked
    });
  }

  const visibleItems = $derived(computeVisible());
  const hasMore = $derived(
    !searchActive &&
      showsViewMoreToggle({
        collapsible,
        showAll,
        itemCount: items.length,
        collapseLimit,
        allChecked
      })
  );

  let wasAllChecked = false;
  $effect(() => {
    if (allChecked && !wasAllChecked) showAll = false;
    wasAllChecked = allChecked;
  });
  const hiddenCount = $derived(showAll ? 0 : Math.max(items.length - visibleItems.length, 0));

  function startAdd() {
    if (readOnly) return;
    draft = {
      id: makeId(),
      name: "",
      amount: 0,
      method: "",
      date: withDate ? dateCeiling : ""
    };
    amountInput = "";
    const preferred = methodDefault ?? { base: "qris", channel: "" };
    methodBase = withMethod ? preferred.base : "";
    methodChannel = withMethod ? preferred.channel : "";
    methodLegacy = "";
    editingId = null;
    adding = true;
  }

  function startEdit(item: ExpenseItem) {
    if (readOnly) return;
    draft = { ...item };
    amountInput = formatAmountInput(item.amount);
    const { baseLabel, channel } = parseMethod(item.method);
    methodBase = methodBaseFromLabel(baseLabel);
    methodChannel = channel;
    methodLegacy = methodBase ? "" : baseLabel;
    adding = false;
    editingId = item.id;
  }

  /**
   * Focus the name field as soon as an editor mounts and keep it visible.
   * An action is used instead of a `bind:this` ref so swapping editors in one
   * flush never loses the target ref.
   */
  function focusEditor(node: HTMLInputElement) {
    node.focus({ preventScroll: true });
    revealAboveKeyboard();
    const timer = window.setTimeout(revealAboveKeyboard, 240);
    return {
      destroy() {
        clearTimeout(timer);
      }
    };
  }

  const TOPBAR_INSET = 68;
  let watchingKeyboard = false;
  let editorResize: ResizeObserver | null = null;

  function keyboardInset(): number {
    const viewport = window.visualViewport;
    if (!viewport) return 0;
    return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
  }

  function revealAboveKeyboard() {
    const viewport = window.visualViewport;
    const active = document.activeElement;
    if (!viewport || !(active instanceof HTMLElement) || !rootEl?.contains(active)) return;

    document.documentElement.style.setProperty("--keyboard-inset", `${keyboardInset()}px`);

    const editor = active.closest<HTMLElement>(".editor") ?? active;
    const rect = editor.getBoundingClientRect();
    const topLimit = viewport.offsetTop + TOPBAR_INSET;
    const bottomLimit = viewport.offsetTop + viewport.height - 16;
    const fits = rect.height <= viewport.height - TOPBAR_INSET - 16;

    let delta = 0;
    if (rect.bottom > bottomLimit) {
      delta = fits ? rect.bottom - bottomLimit : rect.top - topLimit;
    } else if (rect.top < topLimit) {
      delta = rect.top - topLimit;
    }
    if (Math.abs(delta) < 1) return;

    const html = document.documentElement;
    const previous = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollBy(0, delta);
    html.style.scrollBehavior = previous;
  }

  function startKeyboardWatch() {
    if (watchingKeyboard) return;
    window.visualViewport?.addEventListener("resize", revealAboveKeyboard);
    if (typeof ResizeObserver !== "undefined" && rootEl) {
      editorResize = new ResizeObserver(() => revealAboveKeyboard());
      editorResize.observe(rootEl);
    }
    watchingKeyboard = true;
  }

  function stopKeyboardWatch() {
    if (!watchingKeyboard) return;
    window.visualViewport?.removeEventListener("resize", revealAboveKeyboard);
    editorResize?.disconnect();
    editorResize = null;
    watchingKeyboard = false;
    document.documentElement.style.removeProperty("--keyboard-inset");
  }

  $effect(() => {
    if (!adding && editingId === null) return;
    startKeyboardWatch();
    return stopKeyboardWatch;
  });

  // ── Change reporting ──────────────────────────────────────────────────────
  const TOAST_KEY: Record<"add" | "edit" | "delete", string> = {
    add: "toast.added",
    edit: "toast.updated",
    delete: "toast.deleted"
  };

  interface UndoDelete {
    name: string;
    restore: () => unknown;
  }

  async function applyChange(
    nextItems: ExpenseItem[],
    action: "add" | "edit" | "delete",
    undo?: UndoDelete,
    mutator?: (current: ExpenseItem[]) => ExpenseItem[]
  ): Promise<boolean> {
    if (readOnly) return false;
    const completedAll =
      Boolean(allCheckedToast) &&
      highlightedQuery.trim() === "" &&
      justCheckedAll(items, nextItems, checkboxable);
    let result: unknown;
    try {
      result = onMutate && mutator ? onMutate(mutator) : onChange(nextItems);
    } catch (error) {
      console.error("Failed to update expenses:", error);
      toastError(t("toast.saveFailed"));
      return false;
    }
    return reportChange(result, action, undo, completedAll);
  }

  async function reportChange(
    result: unknown,
    action: "add" | "edit" | "delete",
    undo?: UndoDelete,
    completedAll = false
  ): Promise<boolean> {
    try {
      const saved = await result;
      if (saved === false) {
        toastError(t("toast.saveFailed"));
        return false;
      }
      if (undo && action === "delete") {
        toastAction(t("toast.itemDeleted", { name: undo.name }), t("common.undo"), () => {
          void Promise.resolve(undo.restore()).then(
            (restored) => {
              if (restored === false) toastError(t("toast.saveFailed"));
              else toastSuccess(t("toast.restored"));
            },
            (error) => {
              console.error("Failed to restore expense:", error);
              toastError(t("toast.saveFailed"));
            }
          );
        });
        if (completedAll && allCheckedToast) toastSuccess(allCheckedToast);
        return true;
      }
      toastSuccess(completedAll && allCheckedToast ? allCheckedToast : t(TOAST_KEY[action]));
      return true;
    } catch (error) {
      console.error("Failed to update expenses:", error);
      toastError(t("toast.saveFailed"));
      return false;
    }
  }

  function buildCleanDraft(): ExpenseItem | null {
    const existingItem = items.find((item) => item.id === draft.id);
    const clean: ExpenseItem = {
      id: draft.id || makeId(),
      name: draft.name.trim(),
      amount: parseAmountInput(amountInput) || Number(draft.amount) || 0,
      checked: existingItem?.checked ?? draft.checked ?? false,
      createdAt: existingItem?.createdAt ?? draft.createdAt,
      updatedAt: existingItem?.updatedAt ?? draft.updatedAt
    };
    if (withMethod) clean.method = composeMethod();
    if (withDate) {
      const date = draft.date ?? "";
      if (date && !isDateWithin(date, dateFloor, dateCeiling)) {
        toastError(t("expense.dateOutOfRange", { min: dateFloor, max: dateCeiling }));
        return null;
      }
      clean.date = date;
    }
    return clean;
  }

  async function commit() {
    if (readOnly || !canCommit || saving) return;
    const clean = buildCleanDraft();
    if (!clean) return;

    const exists = items.some((item) => item.id === clean.id);
    const nextItems = exists
      ? items.map((item) => (item.id === clean.id ? clean : item))
      : [...items, clean];
    const mutator = (current: ExpenseItem[]) =>
      current.some((item) => item.id === clean.id)
        ? current.map((item) => (item.id === clean.id ? clean : item))
        : [...current, clean];

    if (confirmChanges) {
      const action = exists ? "edit" : "add";
      pendingChange = { run: () => applyChange(nextItems, action, undefined, mutator) };
      return;
    }

    saving = true;
    const saved = await applyChange(nextItems, exists ? "edit" : "add", undefined, mutator);
    saving = false;
    if (saved) {
      adding = false;
      editingId = null;
    }
  }

  async function confirmPending() {
    if (readOnly || !pendingChange || saving) return;
    const pending = pendingChange;
    pendingChange = null;
    saving = true;
    const saved = await pending.run();
    saving = false;
    if (saved) {
      adding = false;
      editingId = null;
    }
  }

  function cancelPending() {
    pendingChange = null;
  }

  function cancel() {
    if (saving) return;
    adding = false;
    editingId = null;
  }

  function editorMoveTargets(): MoveTarget[] {
    return moveTargets.map((target) => ({
      label: target.label,
      onMove: () => {
        if (saving || readOnly || !canCommit) return;
        const clean = buildCleanDraft();
        if (!clean) return;
        const runMove = async () => {
          const ok = await Promise.resolve(target.onMove(clean));
          return ok !== false;
        };
        if (confirmChanges) {
          pendingChange = { run: runMove };
          return;
        }
        saving = true;
        void runMove().then(
          (ok) => {
            saving = false;
            if (ok) editingId = null;
          },
          () => {
            saving = false;
          }
        );
      }
    }));
  }

  function remove(id: string) {
    if (readOnly || singleEntry) return;
    const removedIndex = items.findIndex((item) => item.id === id);
    const target = removedIndex >= 0 ? items[removedIndex] : undefined;
    if (!target) return;
    const before = [...items];
    const restoreMutator = (current: ExpenseItem[]) => {
      if (current.some((item) => item.id === target.id)) return current;
      const next = [...current];
      next.splice(Math.min(removedIndex, next.length), 0, target);
      return next;
    };
    void applyChange(
      before.filter((item) => item.id !== id),
      "delete",
      {
        name: target.name,
        restore: () => (onMutate ? onMutate(restoreMutator) : onChange(before))
      },
      (current) => current.filter((item) => item.id !== id)
    );
    if (editingId === id) editingId = null;
    confirmDeleteId = null;
  }

  function askRemove(id: string) {
    if (readOnly || singleEntry) return;
    confirmDeleteId = id;
  }

  function cancelDelete() {
    confirmDeleteId = null;
  }

  function portalToBody(node: HTMLElement) {
    if (typeof document === "undefined") return {};
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      }
    };
  }

  function modalDialog(node: HTMLElement, onEscape: () => void) {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstBtn = node.querySelector<HTMLElement>("button, [tabindex]");
    (firstBtn ?? node).focus({ preventScroll: true });

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onEscape();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...node.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    node.addEventListener("keydown", handleKeydown);
    return {
      destroy() {
        node.removeEventListener("keydown", handleKeydown);
        previous?.focus({ preventScroll: true });
      }
    };
  }

  function toggleCheck(id: string, event: Event) {
    const input = event.currentTarget as HTMLInputElement | null;
    const current = items.find((item) => item.id === id);
    if (readOnly || checkboxesDisabled) {
      if (input && current) input.checked = Boolean(current.checked);
      return;
    }
    const nextItems = items.map((item) =>
      item.id === id ? { ...item, checked: !item.checked } : item
    );
    const checkMutator = (curr: ExpenseItem[]) =>
      curr.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item));
    if (confirmChanges) {
      if (input && current) input.checked = Boolean(current.checked);
      pendingChange = { run: () => applyChange(nextItems, "edit", undefined, checkMutator) };
      return;
    }
    void applyChange(nextItems, "edit", undefined, checkMutator);
  }
</script>

<div id={sectionId} class="section {tone}" class:no-shift={noRowShift} tabindex="-1" bind:this={rootEl} data-section-key={sectionKey || ""}>
  <div class="section-head">
    <span class="badge">
      {#if icon}
        <BadgeIcon name={icon} />
      {:else}
        {badge}
      {/if}
    </span>
    <span class="section-title">{title}</span>
    <span class="section-total">{formatCurrency(total)}</span>
    {#if !readOnly && !singleEntry}
      <button
        class="add-btn"
        class:open={adding}
        onclick={() => (adding ? cancel() : startAdd())}
        aria-label={adding ? t("expense.cancel") : t("expense.addItem")}
      >{adding ? "−" : "+"}</button>
    {/if}
  </div>

  {#if adding && !readOnly}
    <div in:slide={motionFade(MOTION.fast)}>
      <ExpenseEditor
        mode="add"
        {nameText}
        {amountText}
        bind:draft
        {amountInput}
        {hasName}
        {hasAmount}
        {canCommit}
        {saving}
        {withMethod}
        bind:methodBase
        bind:methodChannel
        {methodLegacy}
        {methodBaseOptions}
        {methodChannelOptions}
        {channelLabel}
        {needsChannel}
        {withDate}
        {isPastPeriod}
        {dateOptions}
        {dateFloor}
        {dateCeiling}
        {todayValue}
        {focusEditor}
        {onAmountInput}
        {onMethodBaseChange}
        onPickDate={pickDate}
        {dateSummary}
        {relativeLabel}
        {formatFullDate}
        onCommit={commit}
        onCancel={cancel}
      />
    </div>
  {/if}

  {#if items.length}
    <ul class="items">
      {#each visibleItems as item (item.id)}
        <ExpenseItemRow
          {item}
          {checkboxable}
          {checkboxesDisabled}
          {readOnly}
          {noRowShift}
          {singleEntry}
          isEditing={editingId === item.id}
          isDraggable={!readOnly && !!sectionKey && !!dragGroup}
          {withDate}
          dateBadge={withDate && item.date ? dateBadgeLabel(item.date) : ""}
          dateFull={withDate && item.date ? formatFullDate(item.date) : ""}
          {highlightedQuery}
          onPointerDown={(e) => onRowPointerDown(e, item)}
          onToggleCheck={(e) => toggleCheck(item.id, e)}
          onStartEdit={() => startEdit(item)}
          onAskRemove={() => askRemove(item.id)}
        />

        {#if editingId === item.id && !readOnly}
          <li class="editor-item" in:slide={motionFade(MOTION.fast)}>
            <ExpenseEditor
              mode="edit"
              {nameText}
              {amountText}
              bind:draft
              {amountInput}
              {hasName}
              {hasAmount}
              {canCommit}
              {saving}
              {withMethod}
              bind:methodBase
              bind:methodChannel
              {methodLegacy}
              {methodBaseOptions}
              {methodChannelOptions}
              {channelLabel}
              {needsChannel}
              {withDate}
              {isPastPeriod}
              {dateOptions}
              {dateFloor}
              {dateCeiling}
              {todayValue}
              moveTargets={editorMoveTargets()}
              {focusEditor}
              {onAmountInput}
              {onMethodBaseChange}
              onPickDate={pickDate}
              {dateSummary}
              {relativeLabel}
              {formatFullDate}
              onCommit={commit}
              onCancel={cancel}
            />
          </li>
        {/if}
      {/each}
    </ul>

    {#if hasMore}
      <button class="more-btn" onclick={() => (showAll = !showAll)}>
        {showAll ? t("expense.viewLess") : t("expense.viewMore", { n: hiddenCount })}
        <span class="more-arrow">{showAll ? "↑" : "↓"}</span>
      </button>
    {/if}
  {/if}

  {#if !items.length && !adding}
    <p class="empty">{t("expense.empty")}</p>
  {/if}

  {#if footerLabel !== undefined}
    <div class="section-footer" class:stackable={checkboxable}>
      <span>{footerLabel}</span>
      {#if checkboxable}
        <span class="footer-check-stats">
          <span class="footer-remaining" class:negative={remaining < 0}>{formatCurrency(remaining)}</span>
          <span class="footer-sub" title={footerSubTitle}>
            {footerSub ?? `${t("expense.remaining")} · ${formatCurrency(checkedTotal)} ${t("expense.paid")}`}
          </span>
        </span>
      {:else}
        <span class:negative={(footerValue ?? total) < 0}>{formatCurrency(footerValue ?? total)}</span>
      {/if}
    </div>
  {/if}

  {#if footerPlan}
    <div class="section-note plan">
      <span>{footerPlan.label}</span>
      <span class="section-note-value">{formatCurrency(footerPlan.value)}</span>
    </div>
    {#if footerPlan.toggle && !readOnly}
      <div class="section-note plan-toggle">
        <label class="switch" title={footerPlan.toggle.checked ? t("expense.markUnpaid") : t("expense.markPaid")}>
          <input
            type="checkbox"
            checked={footerPlan.toggle.checked}
            onchange={(e) => footerPlan?.toggle?.onChange((e.currentTarget as HTMLInputElement).checked)}
          />
          <span class="switch-track"><span class="switch-thumb"></span></span>
          <span class="switch-label">{footerPlan.toggle.label}</span>
        </label>
        {#if footerPlan.toggle.hint}
          <span class="switch-hint">{footerPlan.toggle.hint}</span>
        {/if}
      </div>
    {/if}
  {/if}

  {#if footerNote}
    <div class="section-note">
      <span class="section-note-copy">
        <span>{footerNote.label}</span>
        {#if footerPace}
          <span class="section-note-pace" class:overspent={footerPace.overspent}>{footerPace.label}</span>
        {/if}
      </span>
      <span class="section-note-value" class:negative={footerNote.value < 0}>{formatCurrency(footerNote.value)}</span>
    </div>
  {/if}

  {#if confirmDeleteId}
    {@const target = items.find((i) => i.id === confirmDeleteId)}
    <div
      class="modal-overlay"
      role="presentation"
      use:portalToBody
      onclick={(e) => { if (e.target === e.currentTarget) cancelDelete(); }}
    >
      <div class="modal" role="dialog" aria-modal="true" tabindex="-1" use:modalDialog={cancelDelete}>
        <span class="modal-icon">🗑️</span>
        <h4 class="modal-title">{t("expense.deleteTitle")}</h4>
        <p class="modal-text">
          {t("expense.deleteText", {
            name: target ? target.name : t("expense.thisItem"),
            amount: formatCurrency(target ? target.amount : 0)
          })}
        </p>
        {#if confirmChanges}
          <p class="modal-warning">⚠️ {t("expense.inactiveText")}</p>
        {:else}
          <p class="modal-note">⚠️ {t("expense.deleteNote")}</p>
        {/if}
        <div class="modal-actions">
          <button class="btn-cancel" onclick={cancelDelete}>{t("expense.cancel")}</button>
          <button class="btn-danger" onclick={() => { if (confirmDeleteId) remove(confirmDeleteId); }}>{t("expense.delete")}</button>
        </div>
      </div>
    </div>
  {/if}

  {#if pendingChange}
    <div
      class="modal-overlay"
      role="presentation"
      use:portalToBody
      onclick={(e) => { if (e.target === e.currentTarget) cancelPending(); }}
    >
      <div class="modal" role="dialog" aria-modal="true" tabindex="-1" use:modalDialog={cancelPending}>
        <span class="modal-icon">⚠️</span>
        <h4 class="modal-title">{t("expense.inactiveTitle")}</h4>
        <p class="modal-text">{t("expense.inactiveText")}</p>
        <div class="modal-actions">
          <button class="btn-cancel" onclick={cancelPending}>{t("expense.cancel")}</button>
          <button class="btn-danger" onclick={confirmPending}>{t("expense.continue")}</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .section { background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm); scroll-margin-top: 4.5rem; transition: box-shadow var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out); }
  .section:hover { box-shadow: var(--shadow-md); }

  .section-head { display: flex; align-items: center; gap: 0.65rem; padding: 0.85rem 1.25rem; border-bottom: 1px solid var(--surface-border); }
  .section-title { flex: 1; min-width: 0; font-size: 0.88rem; font-weight: 700; line-height: 1.25; }
  .section-total { flex-shrink: 0; font-size: 0.9rem; font-weight: 700; }
  .badge { width: 28px; height: 28px; border-radius: 7px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; transition: transform var(--dur-base) var(--ease-spring); }
  .section:hover .badge { transform: scale(1.08) rotate(-4deg); }
  .add-btn { width: 28px; height: 28px; border-radius: var(--radius-sm); background: var(--bg-muted); color: var(--text-secondary); font-size: 1rem; line-height: 1; display: flex; align-items: center; justify-content: center; transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), transform var(--dur-base) var(--ease-spring); }
  @media (hover: hover) {
    .add-btn:hover { background: var(--text-primary); color: var(--bg); transform: scale(1.08); }
  }
  .add-btn:active { transform: scale(0.96); }
  .add-btn.open { background: var(--bg-muted); color: var(--text-primary); transform: none; font-size: 1.15rem; }

  .blue .section-head { background: color-mix(in srgb, var(--accent-blue) 7%, transparent); }
  .blue .badge { background: color-mix(in srgb, var(--accent-blue) 15%, transparent); color: var(--accent-blue); }
  .rose .section-head { background: color-mix(in srgb, var(--accent-rose) 7%, transparent); }
  .rose .badge { background: color-mix(in srgb, var(--accent-rose) 15%, transparent); color: var(--accent-rose); }
  .gold .section-head { background: color-mix(in srgb, var(--accent-gold) 7%, transparent); }
  .gold .badge { background: color-mix(in srgb, var(--accent-gold) 15%, transparent); color: var(--accent-gold-ink); }
  .teal .section-head { background: color-mix(in srgb, var(--accent-teal) 7%, transparent); }
  .teal .badge { background: color-mix(in srgb, var(--accent-teal) 15%, transparent); color: var(--accent-teal); }

  .editor-item { list-style: none; background: var(--bg); border-bottom: 1px solid var(--surface-border); }
  .editor-item :global(.editor) { border-bottom: none; }

  .items { list-style: none; }
  .no-shift:hover .badge,
  .section.no-shift:hover .badge { transform: none; }

  .empty { padding: 1rem 1.25rem; font-size: 0.82rem; color: var(--text-tertiary); }

  .more-btn {
    display: flex; align-items: center; justify-content: center; gap: 0.35rem;
    width: 100%; padding: 0.5rem;
    background: var(--bg-muted); color: var(--text-secondary);
    font-size: 0.78rem; font-weight: 700;
    border-top: 1px solid var(--surface-border);
    transition: all var(--dur-fast) var(--ease-out);
  }
  .more-btn:hover { background: var(--surface); color: var(--accent-gold); }
  .more-arrow { font-size: 0.8rem; line-height: 1; }

  .section-footer {
    display: flex; justify-content: space-between; align-items: center;
    padding: 0.7rem 1.25rem; font-size: 0.8rem; font-weight: 600;
    border-top: 1px solid var(--surface-border);
    border-left: 4px solid var(--footer-accent, var(--surface-border));
    background: var(--footer-bg, var(--bg-muted));
  }
  .section-footer .negative { color: var(--danger); }
  .footer-check-stats { display: flex; align-items: baseline; gap: 0.6rem; }
  .footer-remaining { font-size: 0.9rem; font-weight: 700; }
  .footer-sub { font-size: 0.72rem; font-weight: 500; color: var(--text-tertiary); }

  .section-footer > span:first-child {
    font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em;
    color: var(--footer-accent, var(--text-secondary));
  }
  .footer-check-stats .footer-remaining,
  .section-footer > span:last-child {
    color: var(--footer-accent, var(--text-primary));
  }
  .footer-check-stats .footer-sub { color: var(--text-tertiary); }
  .section-footer .negative,
  .footer-check-stats .footer-remaining.negative { color: var(--danger); }

  @media (max-width: 768px) {
    .section-footer.stackable {
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-start;
      gap: 0.4rem;
      padding-top: 0.8rem;
      padding-bottom: 0.85rem;
    }
    .section-footer.stackable .footer-check-stats {
      width: 100%;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.1rem 0.45rem;
    }
    .section-footer.stackable .footer-remaining { font-size: 0.8rem; line-height: 1.2; }
    .section-footer.stackable .footer-sub { font-size: 0.72rem; line-height: 1.35; }
  }

  .section-note {
    display: flex; justify-content: space-between; align-items: center; gap: 0.5rem;
    padding: 0.55rem 1.25rem; font-size: 0.78rem; font-weight: 600;
    border-top: 1px solid var(--surface-border);
    background: color-mix(in srgb, var(--footer-accent, var(--accent-blue)) 7%, transparent);
    color: var(--text-secondary);
  }
  .section-note-copy { display: flex; flex-direction: column; gap: 0.12rem; min-width: 0; }
  .section-note-pace { font-size: var(--fs-caption); font-weight: 600; color: var(--text-tertiary); }
  .section-note-pace.overspent { color: var(--danger); }
  .section-note.plan { background: transparent; border-top-style: dashed; color: var(--text-tertiary); }
  .section-note .section-note-value { font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .section-note .section-note-value.negative { color: var(--danger); }

  .section-note.plan-toggle { justify-content: flex-start; gap: 0.6rem; border-top: none; background: transparent; }
  .switch { display: inline-flex; align-items: center; gap: 0.55rem; cursor: pointer; user-select: none; }
  .switch input { position: absolute; opacity: 0; width: 0; height: 0; }
  .switch-track {
    position: relative; width: 36px; height: 20px; flex-shrink: 0;
    border-radius: var(--radius-pill); background: var(--bg-muted);
    border: 1px solid var(--surface-border);
    transition: background var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out);
  }
  .switch-thumb {
    position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
    border-radius: var(--radius-circle); background: var(--surface);
    box-shadow: var(--shadow-sm);
    transition: transform var(--dur-fast) var(--ease-out);
  }
  .switch input:checked + .switch-track { background: var(--accent-teal); border-color: var(--accent-teal); }
  .switch input:checked + .switch-track .switch-thumb { transform: translateX(16px); }
  .switch input:focus-visible + .switch-track { box-shadow: var(--focus-ring-teal); }
  .switch-label { font-size: 0.78rem; font-weight: 700; color: var(--text-secondary); }
  .switch-hint { font-size: var(--fs-caption); color: var(--text-tertiary); margin-left: auto; }

  .gold .section-footer { --footer-accent: var(--accent-gold-ink); --footer-bg: color-mix(in srgb, var(--accent-gold) 8%, transparent); }
  .rose .section-footer { --footer-accent: var(--accent-rose-ink); --footer-bg: color-mix(in srgb, var(--accent-rose) 8%, transparent); }
  .blue .section-footer { --footer-accent: var(--accent-blue-ink); --footer-bg: color-mix(in srgb, var(--accent-blue) 8%, transparent); }
  .teal .section-footer { --footer-accent: var(--accent-teal); --footer-bg: color-mix(in srgb, var(--accent-teal) 8%, transparent); }

  .modal-overlay {
    position: fixed; inset: 0; z-index: var(--z-modal);
    display: flex; align-items: center; justify-content: center;
    background: var(--scrim);
    backdrop-filter: blur(3px);
    padding: 1.25rem;
  }
  .modal {
    background: var(--surface); border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg); padding: 1.75rem 1.75rem 1.5rem;
    width: 100%; max-width: 360px; text-align: center;
    animation: scaleIn 0.2s ease;
  }
  .modal-icon { font-size: 2rem; display: block; margin-bottom: 0.75rem; }
  .modal-title { font-size: 1.05rem; font-weight: 800; color: var(--text-primary); margin-bottom: 0.4rem; }
  .modal-text { font-size: 0.85rem; color: var(--text-secondary); line-height: 1.5; margin-bottom: 1.25rem; }
  .modal-warning {
    font-size: 0.78rem; font-weight: 600; line-height: 1.45;
    color: var(--accent-gold); background: var(--accent-gold-light);
    border-radius: var(--radius-sm); padding: 0.5rem 0.65rem;
    margin: -0.6rem 0 1.1rem; text-align: left;
  }
  .modal-note {
    font-size: 0.78rem; font-weight: 600; line-height: 1.45;
    color: var(--text-tertiary); background: var(--bg-muted);
    border-radius: var(--radius-sm); padding: 0.5rem 0.65rem;
    margin: -0.6rem 0 1.1rem; text-align: left;
  }
  .modal-actions { display: flex; gap: 0.6rem; justify-content: center; }
  .btn-cancel { padding: 0.5rem 1.05rem; border-radius: var(--radius-sm); background: transparent; border: 1px solid var(--surface-border); color: var(--text-secondary); font-size: 0.8rem; font-weight: 600; }
  .btn-cancel:hover { background: var(--bg-muted); }
  .btn-danger { padding: 0.55rem 1.15rem; border-radius: var(--radius-sm); background: var(--danger); color: var(--on-accent); font-size: 0.825rem; font-weight: 700; }
  .btn-danger:hover { background: color-mix(in srgb, var(--danger) 85%, #000); }

  :global(body.drag-in-progress) { cursor: grabbing; }
  :global(body.drag-in-progress *) { cursor: grabbing; }

  :global(.drag-ghost) {
    z-index: var(--z-drag);
    opacity: 0.7; box-shadow: var(--shadow-lg);
    border-radius: var(--radius-md);
    background: var(--surface);
  }

  :global(.section.is-drop-target) {
    outline: 2px dashed var(--accent-blue);
    outline-offset: -2px;
    border-radius: var(--radius-lg);
  }
</style>
