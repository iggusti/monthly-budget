<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { fade } from "svelte/transition";
  import { onMount, untrack } from "svelte";
  import { MOTION, motionFade, prefersReducedMotion, setMonthNavDirection } from "#lib/motion";
  import ExpenseSection from "#lib/components/ExpenseSection.svelte";
  import BudgetSummaryCards from "#lib/components/BudgetSummaryCards.svelte";
  import BudgetCharts from "#lib/components/BudgetCharts.svelte";
  import PeriodDatesEditor from "#lib/components/PeriodDatesEditor.svelte";
  import MonthSectionNav from "#lib/components/MonthSectionNav.svelte";
  import { subscribeBudget, fetchBudget, fetchMonthIds, mutateBudget } from "#lib/budget-store";
  import {
    BUDGET_SECTION_KEYS,
    computeTotals,
    createBudgetFromPrevious,
    createEmptyBudget,
    formatCurrency,
    formatPeriod,
    totalExpenses,
    type MonthBudget,
    type ExpenseItem,
    type DailyExpense,
    type ExpenseSectionKey
  } from "#lib/types";
  import { isAuthenticated } from "#lib/auth";
  import {
    canEditDailyExpenses,
    canMarkWifeFixedPaid,
    currentPeriodId,
    dailyAllowance,
    isFuturePeriodId,
    isPastPeriodId,
    isPeriodLocked,
    isUpcomingPeriod,
    monthLabel,
    periodDateRange,
    previousMonthId,
    remainingPeriodDays
  } from "#lib/period";
  import { matchesQuery } from "#lib/search";
  import { justCheckedAll } from "#lib/expense-list";
  import { equalSplitCardKind, isPeriodStartDay } from "#lib/equal-split";
  import { DAILY_METHOD_DEFAULTS } from "#lib/expense-methods";
  import { t, lang } from "#lib/i18n.svelte";
  import SearchBar from "#lib/components/SearchBar.svelte";
  import Seo from "#lib/components/Seo.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";
  import { toastAction, toastError, toastSuccess } from "#lib/toast.svelte";

  const monthId = $derived(page.params.id ?? "");

  let now = $state(new Date());

  /** Month pages outside the active period require confirmation before edits. */
  const isActiveMonth = $derived(monthId === currentPeriodId(now));
  const isUpcomingMonth = $derived(isUpcomingPeriod(monthId, now));
  const confirmFixedChanges = $derived(!isActiveMonth && !isUpcomingMonth);

  onMount(() => {
    const timer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(timer);
  });

  const wifeFixedChecksLocked = $derived(isActiveMonth && !canMarkWifeFixedPaid(monthId, now));

  let allMonthIds = $state<string[]>([]);

  const currentIndex = $derived(allMonthIds.indexOf(monthId));
  const prevMonthId = $derived(currentIndex > 0 ? allMonthIds[currentIndex - 1] : null);
  const nextMonthId = $derived(currentIndex >= 0 && currentIndex < allMonthIds.length - 1 ? allMonthIds[currentIndex + 1] : null);
  const canGoPrevious = $derived(prevMonthId != null);
  const canGoNext = $derived(nextMonthId != null && !isFuturePeriodId(nextMonthId, now));

  const locale = $derived(lang.value === "id" ? "id-ID" : "en-US");
  const navMonthLabel = $derived(monthId ? monthLabel(monthId, locale) : "");

  let budget = $state<MonthBudget>(createEmptyBudget("2026-01"));
  let loading = $state(true);
  let navLoading = $state(true);
  let savingCount = $state(0);
  const saving = $derived(savingCount > 0);
  let mutationSeq = 0;
  let savedAt = $state<string>("");
  let showSectionNav = $state(false);
  let searchQuery = $state("");

  const visibleItemsPerSection = $derived(
    BUDGET_SECTION_KEYS.map((sectionKey, index) => {
      let items: ExpenseItem[] = [];
      if (sectionKey === "husbandIncome") {
        items = [{ id: "husband-income", name: t("month.husbandIncome"), amount: budget.husbandIncome, method: undefined }];
      } else if (sectionKey === "wifeIncome") {
        items = [{ id: "wife-income", name: t("month.wifeIncome"), amount: budget.wifeIncome, method: undefined }];
      } else {
        items = (budget[sectionKey as keyof MonthBudget] ?? []) as ExpenseItem[];
      }
      return {
        index,
        key: sectionKey,
        title: t(`month.section${index + 1}`),
        items: items.filter((item) => matchesQuery(item.name, item.method, searchQuery))
      };
    })
  );

  const searchActive = $derived(searchQuery.trim().length > 0);
  const matchedSections = $derived(
    visibleItemsPerSection.map((section) => section.items.length > 0)
  );
  const firstMatchedIndex = $derived(matchedSections.indexOf(true));

  function scrollToSection(target: HTMLElement): void {
    if (typeof window === "undefined") return;
    const scrollMargin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const top = target.getBoundingClientRect().top + window.scrollY - scrollMargin;
    window.scrollTo({
      top: Math.max(0, top),
      left: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth"
    });
  }

  $effect(() => {
    const query = searchQuery.trim();
    if (!query) return;
    const matched = untrack(() => firstMatchedIndex);
    if (matched !== -1) {
      const target = document.getElementById(`section-${matched + 1}`);
      if (target) scrollToSection(target);
    }
  });

  function goToSection(index: number) {
    showSectionNav = false;
    const target = document.getElementById(`section-${index}`);
    if (!target) return;
    scrollToSection(target);
    target.focus({ preventScroll: true });
  }

  function goToMonth(id: string | null) {
    if (!id) return;
    showSectionNav = false;
    setMonthNavDirection(monthId, id);
    void goto(`/month/${id}`);
  }

  let isNarrow = $state(false);
  $effect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 768px)");
    const update = () => (isNarrow = mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  });

  const totals = $derived(computeTotals(budget));

  const pendingWifeToHusbandTransfer = $derived(
    totals.equalSplitTransfer < 0 ? -totals.equalSplitTransfer : 0
  );
  const showTransferReceived = $derived(pendingWifeToHusbandTransfer > 0);
  const husbandPlanReduction = $derived(
    showTransferReceived && !budget.transferReceived ? pendingWifeToHusbandTransfer : 0
  );
  const husbandSalaryPlan = $derived(totals.equalSplitAmount - husbandPlanReduction);
  const husbandSalaryRemaining = $derived(husbandSalaryPlan - totals.husbandDailyFromSalaryTotal);
  const wifeSalaryRemaining = $derived(totals.equalSplitAmount - totals.wifeDailyFromSalaryTotal);

  const showEqualSplitTransfer = $derived(
    equalSplitCardKind(
      totals.equalSplitTransfer,
      budget.transferReceived ?? false,
      isActiveMonth && isPeriodStartDay(budget.periodStart ?? `${monthId}-25`, now)
    ) === "transfer"
  );
  const transferDirection = $derived(
    totals.equalSplitTransfer >= 0
      ? `${t("common.husband")} → ${t("common.wife")}`
      : `${t("common.wife")} → ${t("common.husband")}`
  );

  const dailyFromSalaryTotal = $derived(
    totals.husbandDailyFromSalaryTotal + totals.wifeDailyFromSalaryTotal
  );
  const dailyFromSavingsTotal = $derived(
    totals.husbandDailyFromSavingsTotal + totals.wifeDailyFromSavingsTotal
  );

  const totalExpense = $derived(totalExpenses(totals));
  const husbandTotalExpense = $derived(
    totals.husbandFixedTotal + totals.husbandDailyFromSalaryTotal + totals.husbandDailyFromSavingsTotal
  );
  const wifeTotalExpense = $derived(
    totals.wifeFixedTotal + totals.wifeDailyFromSalaryTotal + totals.wifeDailyFromSavingsTotal
  );

  const husbandIncomeValue = $derived(Math.max(budget.husbandIncome, 0));
  const wifeIncomeValue = $derived(Math.max(budget.wifeIncome, 0));
  const incomeBars = $derived([
    {
      key: "combined",
      label: t("month.chartCombined"),
      husband: husbandIncomeValue,
      wife: wifeIncomeValue,
      total: husbandIncomeValue + wifeIncomeValue,
      combined: true
    },
    { key: "husband", label: t("common.husband"), husband: husbandIncomeValue, wife: 0, total: husbandIncomeValue, combined: false },
    { key: "wife", label: t("common.wife"), husband: 0, wife: wifeIncomeValue, total: wifeIncomeValue, combined: false }
  ]);

  const expenseBars = $derived([
    {
      key: "allTotal",
      label: t("month.chartFixedSalarySavingsShort"),
      husband:
        Math.max(totals.husbandFixedTotal, 0) +
        Math.max(totals.husbandDailyFromSalaryTotal, 0) +
        Math.max(totals.husbandDailyFromSavingsTotal, 0),
      wife:
        Math.max(totals.wifeFixedTotal, 0) +
        Math.max(totals.wifeDailyFromSalaryTotal, 0) +
        Math.max(totals.wifeDailyFromSavingsTotal, 0)
    },
    {
      key: "fixedSalary",
      label: t("month.chartFixedSalaryShort"),
      husband: Math.max(totals.husbandFixedTotal, 0) + Math.max(totals.husbandDailyFromSalaryTotal, 0),
      wife: Math.max(totals.wifeFixedTotal, 0) + Math.max(totals.wifeDailyFromSalaryTotal, 0)
    },
    {
      key: "fixed",
      label: t("month.chartFixedShort"),
      husband: Math.max(totals.husbandFixedTotal, 0),
      wife: Math.max(totals.wifeFixedTotal, 0)
    },
    {
      key: "salary",
      label: t("month.chartSalaryShort"),
      husband: Math.max(totals.husbandDailyFromSalaryTotal, 0),
      wife: Math.max(totals.wifeDailyFromSalaryTotal, 0)
    },
    {
      key: "savings",
      label: t("month.chartSavingsShort"),
      husband: Math.max(totals.husbandDailyFromSavingsTotal, 0),
      wife: Math.max(totals.wifeDailyFromSavingsTotal, 0)
    }
  ].map((b) => ({ ...b, total: b.husband + b.wife })));

  $effect(() => {
    if (!isAuthenticated()) {
      void goto("/login");
      return;
    }
    if (!monthId) return;

    navLoading = true;
    void fetchMonthIds().then((ids) => {
      allMonthIds = ids;
      navLoading = false;
    });

    if (untrack(() => budget.id) !== monthId) {
      budget = createEmptyBudget(monthId);
      loading = true;
    }

    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    let seededFromPrev = false;
    subscribeBudget(
      monthId,
      (next, exists) => {
        if (disposed) return;
        if (exists) {
          budget = next;
          loading = false;
          if (!allMonthIds.includes(monthId)) {
            allMonthIds = [...allMonthIds, monthId].sort();
          }
          return;
        }
        if (!seededFromPrev && !isPastPeriodId(monthId, now)) {
          seededFromPrev = true;
          void fetchBudget(previousMonthId(monthId))
            .then((prev) => {
              if (disposed || mutationSeq > 0) return;
              budget = createBudgetFromPrevious(monthId, prev);
              loading = false;
            })
            .catch(() => {
              if (!disposed) {
                budget = next;
                loading = false;
              }
            });
        } else {
          budget = next;
          loading = false;
        }
      },
      () => {
        if (disposed) return;
        loading = false;
        toastError(t("toast.loadFailed"));
      }
    )
      .then((stop) => {
        if (disposed) stop();
        else unsubscribe = stop;
      })
      .catch((error) => {
        console.error(`Failed to subscribe to budget ${monthId}:`, error);
        if (!disposed) {
          loading = false;
          toastError(t("toast.loadFailed"));
        }
      });

    return () => {
      disposed = true;
      unsubscribe?.();
    };
  });

  async function runMutation(mutator: (latest: MonthBudget) => MonthBudget): Promise<boolean> {
    const seq = ++mutationSeq;
    const previous = budget;
    budget = mutator(previous);
    savingCount += 1;
    try {
      const committed = await mutateBudget(monthId, mutator, previous);
      if (seq === mutationSeq) budget = committed;
      savedAt = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
      if (!allMonthIds.includes(monthId)) {
        allMonthIds = [...allMonthIds, monthId].sort();
      }
      return true;
    } catch (error) {
      if (seq === mutationSeq) budget = previous;
      console.error("Save failed:", error);
      return false;
    } finally {
      savingCount = Math.max(0, savingCount - 1);
    }
  }

  function update<K extends keyof MonthBudget>(key: K, value: MonthBudget[K]): Promise<boolean> {
    return runMutation((latest) => ({ ...latest, [key]: value }));
  }

  function mutateSection(
    key: ExpenseSectionKey,
    mutator: (current: ExpenseItem[]) => ExpenseItem[]
  ): Promise<boolean> {
    return runMutation((latest) => {
      const current = (latest[key] ?? []) as ExpenseItem[];
      const next = mutator(current);
      return {
        ...latest,
        [key]: key.includes("Daily") ? toDailyExpenses(next) : next
      };
    });
  }

  const isPastMonth = $derived(isPastPeriodId(monthId, now));
  const isLocked = $derived(isPeriodLocked(monthId, budget.locked, now));
  const canLock = $derived(isPastMonth && budget.locked === false);
  const canEditDaily = $derived(canEditDailyExpenses(monthId, now));

  const fallbackRange = $derived(periodDateRange(monthId || "2026-01"));
  const activePeriodStart = $derived(budget.periodStart ?? fallbackRange.start);
  const activePeriodEnd = $derived(budget.periodEnd ?? fallbackRange.end);
  const displayPeriod = $derived(formatPeriod(activePeriodStart, activePeriodEnd, locale) || budget.period);

  const daysRemaining = $derived(
    isActiveMonth ? remainingPeriodDays(activePeriodEnd, now) : 0
  );

  function buildPaceHint(remainingAmount: number): { label: string; overspent?: boolean } | null {
    if (!isActiveMonth || daysRemaining <= 0) return null;
    const perDay = dailyAllowance(remainingAmount, daysRemaining);
    if (perDay === null) return null;
    if (remainingAmount < 0) {
      return {
        label: t("month.dailyAllowanceOverspent", { days: daysRemaining }),
        overspent: true
      };
    }
    return {
      label: t("month.dailyAllowance", { amount: formatCurrency(perDay), days: daysRemaining }),
      overspent: false
    };
  }

  const husbandPaceHint = $derived(buildPaceHint(husbandSalaryRemaining));
  const wifePaceHint = $derived(buildPaceHint(wifeSalaryRemaining));

  async function savePeriodDates(start: string, end: string, formattedPeriod: string): Promise<boolean> {
    return runMutation((latest) => ({
      ...latest,
      periodStart: start,
      periodEnd: end,
      period: formattedPeriod || latest.period
    }));
  }

  async function setLocked(locked: boolean): Promise<void> {
    if (!(await update("locked", locked))) {
      toastError(t("toast.saveFailed"));
      return;
    }
    if (locked) {
      toastAction(t("month.lockedToast"), t("backup.undo"), () => void setLocked(false));
    } else {
      toastSuccess(t("month.unlockedToast"));
    }
  }

  async function setTransferReceived(received: boolean) {
    if (!showTransferReceived) return;
    const saved = await update("transferReceived", received);
    if (saved) {
      toastSuccess(received ? t("toast.transferReceived") : t("toast.transferPending"));
    } else {
      toastError(t("toast.saveFailed"));
    }
  }

  const SECTION_FIELDS: Record<string, keyof MonthBudget> = {
    hf: "husbandFixed",
    wf: "wifeFixed",
    hs: "husbandDailyFromSalary",
    hsv: "husbandDailyFromSavings",
    ws: "wifeDailyFromSalary",
    wsv: "wifeDailyFromSavings"
  };

  type DropField =
    | "husbandFixed"
    | "wifeFixed"
    | "husbandDailyFromSalary"
    | "husbandDailyFromSavings"
    | "wifeDailyFromSalary"
    | "wifeDailyFromSavings";

  const DROP_TARGET: Record<DropField, { person: string; kind: string }> = {
    husbandFixed: { person: "common.husband", kind: "common.fixed" },
    wifeFixed: { person: "common.wife", kind: "common.fixed" },
    husbandDailyFromSalary: { person: "common.husband", kind: "common.salary" },
    husbandDailyFromSavings: { person: "common.husband", kind: "common.savings" },
    wifeDailyFromSalary: { person: "common.wife", kind: "common.salary" },
    wifeDailyFromSavings: { person: "common.wife", kind: "common.savings" }
  };

  function toDailyExpenses(items: ExpenseItem[]): DailyExpense[] {
    return items.map(({ id, name, amount, method, date, createdAt, updatedAt }) => ({
      id,
      name,
      amount,
      method: method ?? "",
      date: date ?? "",
      ...(createdAt ? { createdAt } : {}),
      ...(updatedAt ? { updatedAt } : {})
    }));
  }

  function movedMessage(field: DropField): string {
    const target = DROP_TARGET[field];
    return t("toast.movedTo", {
      person: t(target.person),
      kind: t(target.kind)
    });
  }

  async function moveItem(item: ExpenseItem, fromKey: string, toField: DropField): Promise<boolean> {
    const fromField = SECTION_FIELDS[fromKey];
    if (!fromField || fromField === toField) return false;

    const src = (budget[fromField] as ExpenseItem[]) ?? [];
    if (!src.some((i) => i.id === item.id)) return false;

    const prevHusbandFixed = [...(budget.husbandFixed ?? [])];
    const prevWifeFixed = [...(budget.wifeFixed ?? [])];

    const movedItem = toField.includes("Daily") ? toDailyExpenses([item])[0] : item;
    const saved = await runMutation((latest) => {
      const latestSrc = (latest[fromField] as ExpenseItem[]) ?? [];
      const latestDst = (latest[toField] as ExpenseItem[]) ?? [];
      if (!latestSrc.some((i) => i.id === item.id)) return latest;
      return {
        ...latest,
        [fromField]: latestSrc.filter((i) => i.id !== item.id),
        [toField]: [...latestDst.filter((i) => i.id !== item.id), movedItem]
      } as MonthBudget;
    });

    if (saved) {
      toastSuccess(movedMessage(toField));
      if (justCheckedAll(prevHusbandFixed, budget.husbandFixed ?? [], true)) {
        toastSuccess(t("toast.husbandFixedAllChecked"));
      }
      if (justCheckedAll(prevWifeFixed, budget.wifeFixed ?? [], true)) {
        toastSuccess(t("toast.wifeFixedAllChecked"));
      }
    } else {
      toastError(t("toast.saveFailed"));
    }
    return saved;
  }

  const SKELETON_SECTIONS = [
    { rows: 1, check: false, daily: false, footer: false, plan: false },
    { rows: 1, check: false, daily: false, footer: false, plan: false },
    { rows: 4, check: true, daily: false, footer: true, plan: false },
    { rows: 4, check: true, daily: false, footer: true, plan: false },
    { rows: 3, check: false, daily: true, footer: true, plan: true },
    { rows: 3, check: false, daily: true, footer: true, plan: false },
    { rows: 2, check: false, daily: true, footer: true, plan: true },
    { rows: 2, check: false, daily: true, footer: true, plan: false }
  ];
</script>

{#snippet lockButton(locked: boolean)}
  <button
    class="lock-btn"
    class:unlocking={locked}
    onclick={() => void setLocked(!locked)}
    aria-label={t(locked ? "month.unlock" : "month.lock")}
  >
    {#if locked}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 7.5-2" />
      </svg>
    {:else}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    {/if}
    {t(locked ? "month.unlock" : "month.lock")}
  </button>
{/snippet}

<Seo
  title={t("month.pageTitle", { title: navMonthLabel || budget.title })}
  description={t("seo.monthDescription")}
  path={`/month/${monthId}`}
/>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape") showSectionNav = false;
  }}
  onresize={() => {
    if (window.innerWidth > 768) showSectionNav = false;
  }}
/>

<div class="page">
  <div class="page-header animate-stagger" in:fade={motionFade(MOTION.base)}>
    <div class="header-top">
      <a href="/" class="back-btn" aria-label={t("month.allMonths")}>← <span class="back-text">{t("month.allMonths")}</span></a>
      <div class="header-side">
        {#if loading}
          <Skeleton width="100%" height="3.5rem" radius="var(--radius-md)" style="max-width:360px;" />
        {:else}
          <SearchBar
            query={searchQuery}
            onQueryChange={(q: string) => (searchQuery = q)}
            onClear={() => (searchQuery = "")}
          />
        {/if}
        <span class="save-state" class:saving aria-live="polite">
          {#if loading}{t("common.loading")}{:else if saving}{t("month.saving")}{:else if savedAt}{t("month.saved", { time: savedAt })}{/if}
        </span>
      </div>
    </div>
    <div class="header-meta">
      {#if loading}
        <div class="header-titleblock">
          <Skeleton width="210px" height="1.86rem" />
          <div class="period-skel-row">
            <Skeleton width="165px" height="1.28rem" />
            <Skeleton width="22px" height="22px" radius="var(--radius-xs)" />
          </div>
        </div>
        <div class="header-actions">
          <Skeleton width="128px" height="2.15rem" radius="var(--radius-pill)" />
        </div>
      {:else}
        <div class="header-titleblock">
          <h1 class="page-title">{navMonthLabel || budget.title}</h1>
          <PeriodDatesEditor
            periodLabel={displayPeriod}
            periodStart={activePeriodStart}
            periodEnd={activePeriodEnd}
            readOnly={isLocked}
            onSave={savePeriodDates}
          />
        </div>
        {#if isLocked || canLock}
          <div class="header-actions">
            {@render lockButton(isLocked)}
          </div>
        {/if}
      {/if}
    </div>
  </div>

  <BudgetSummaryCards
    {loading}
    totalIncome={totals.totalIncome}
    husbandIncome={budget.husbandIncome}
    wifeIncome={budget.wifeIncome}
    {showEqualSplitTransfer}
    equalSplitTransfer={totals.equalSplitTransfer}
    equalSplitAmount={totals.equalSplitAmount}
    {transferDirection}
    {totalExpense}
    {husbandTotalExpense}
    {wifeTotalExpense}
    {dailyFromSavingsTotal}
    husbandDailyFromSavingsTotal={totals.husbandDailyFromSavingsTotal}
    wifeDailyFromSavingsTotal={totals.wifeDailyFromSavingsTotal}
  />

  <BudgetCharts
    {loading}
    {incomeBars}
    {expenseBars}
    totalIncome={totals.totalIncome}
    husbandIncome={budget.husbandIncome}
    wifeIncome={budget.wifeIncome}
    {totalExpense}
    totalFixedExpenses={totals.totalFixedExpenses}
    balanceAfterFixed={totals.balanceAfterFixed}
    {dailyFromSalaryTotal}
    {dailyFromSavingsTotal}
    {isNarrow}
  />

  {#if loading}
    <div class="sections" aria-hidden="true">
      {#each SKELETON_SECTIONS as sec}
        <div class="section-skeleton">
          <div class="section-skeleton-head">
            <Skeleton width="28px" height="28px" radius="7px" />
            <Skeleton width="55%" height="1.15rem" style="flex:1;" />
            <Skeleton width="76px" height="1.1rem" />
            <Skeleton width="28px" height="28px" radius="var(--radius-sm)" />
          </div>
          {#each Array(sec.rows) as _}
            <div class="section-skeleton-row">
              <div class="section-skeleton-left">
                {#if sec.check || sec.daily}
                  <Skeleton width="22px" height="22px" radius="6px" />
                {/if}
                {#if sec.check}
                  <Skeleton width="18px" height="18px" radius="5px" />
                {/if}
                <div class="section-skeleton-name">
                  <Skeleton width="48%" height="1.2rem" />
                  {#if sec.daily}
                    <Skeleton width="58px" height="1.05rem" radius="var(--radius-xs)" />
                    <Skeleton width="74px" height="1.05rem" radius="var(--radius-pill)" />
                  {/if}
                </div>
              </div>
              <div class="section-skeleton-right">
                <Skeleton width="68px" height="1.2rem" />
                <Skeleton width="26px" height="26px" radius="var(--radius-sm)" />
                <Skeleton width="26px" height="26px" radius="var(--radius-sm)" />
              </div>
            </div>
          {/each}
          {#if sec.footer}
            <div class="section-skeleton-footer" class:stackable={sec.check}>
              <Skeleton width="108px" height="1.05rem" />
              {#if sec.check}
                <div class="section-skeleton-footer-stats">
                  <Skeleton width="82px" height="1.2rem" />
                  <Skeleton width="124px" height="1.02rem" />
                </div>
              {:else}
                <Skeleton width="86px" height="1.15rem" />
              {/if}
            </div>
          {/if}
          {#if sec.plan}
            <div class="section-skeleton-note plan">
              <Skeleton width="112px" height="1.12rem" />
              <Skeleton width="86px" height="1.12rem" />
            </div>
            <div class="section-skeleton-note">
              <div class="section-skeleton-note-copy">
                <Skeleton width="98px" height="1.12rem" />
                <Skeleton width="132px" height="1.02rem" />
              </div>
              <Skeleton width="86px" height="1.12rem" />
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    {#if isLocked}
      <div class="lock-notice" in:fade={motionFade(MOTION.base, 110)}>
        <div class="lock-notice-copy">
          <strong>{t("month.lockedTitle")}</strong>
          <p>{t("month.lockedText")}</p>
        </div>
        {@render lockButton(true)}
      </div>
    {/if}
    {#if isUpcomingMonth && !isLocked}
      <p class="upcoming-daily-notice">{t("month.upcomingDailyNotice")}</p>
    {/if}

    <div class="sections animate-stagger" in:fade={motionFade(MOTION.base, 110)}>
      {#if !searchActive || matchedSections[0]}
        <ExpenseSection
          sectionId="section-1"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked}
          noRowShift
          singleEntry
          title={t("month.section1")}
          sectionIndex={0}
          highlightedQuery={searchQuery}
          badge="♂"
          icon="income"
          tone="blue"
          nameLabel={t("month.sourceLabel")}
          items={visibleItemsPerSection[0]?.items ?? [{ id: "husband-income", name: t("month.husbandIncome"), amount: budget.husbandIncome }]}
          onChange={(items: ExpenseItem[]) => update("husbandIncome", items[0]?.amount ?? 0)}
        />
      {/if}

      {#if !searchActive || matchedSections[1]}
        <ExpenseSection
          sectionId="section-2"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked}
          noRowShift
          singleEntry
          title={t("month.section2")}
          sectionIndex={1}
          highlightedQuery={searchQuery}
          badge="♀"
          icon="income"
          tone="rose"
          nameLabel={t("month.sourceLabel")}
          items={visibleItemsPerSection[1]?.items ?? [{ id: "wife-income", name: t("month.wifeIncome"), amount: budget.wifeIncome }]}
          onChange={(items: ExpenseItem[]) => update("wifeIncome", items[0]?.amount ?? 0)}
        />
      {/if}

      {#if !searchActive || matchedSections[2]}
        <ExpenseSection
          sectionId="section-3"
          confirmChanges={confirmFixedChanges}
          readOnly={isLocked}
          title={t("month.section3")}
          sectionIndex={2}
          highlightedQuery={searchQuery}
          badge="♂"
          icon="fixed"
          tone="blue"
          checkboxable
          collapsible
          allCheckedToast={t("toast.husbandFixedAllChecked")}
          items={budget.husbandFixed}
          onChange={(items: ExpenseItem[]) => update("husbandFixed", items)}
          onMutate={(m) => mutateSection("husbandFixed", m)}
          footerLabel={t("month.husbandFixedRemaining")}
          sectionKey="hf"
          dragGroup="fixed"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "husbandFixed")}
          moveTargets={[{ label: `${t("common.wife")} · ${t("common.fixed")}`, onMove: (item) => moveItem(item, "hf", "wifeFixed") }]}
        />
      {/if}

      {#if !searchActive || matchedSections[3]}
        <ExpenseSection
          sectionId="section-4"
          confirmChanges={confirmFixedChanges}
          readOnly={isLocked}
          title={t("month.section4")}
          sectionIndex={3}
          highlightedQuery={searchQuery}
          badge="♀"
          icon="fixed"
          tone="rose"
          footerSub={wifeFixedChecksLocked ? t("month.wifeFixedCheckHint") : undefined}
          footerSubTitle={wifeFixedChecksLocked ? t("month.wifeFixedCheckLocked") : undefined}
          checkboxable
          checkboxesDisabled={wifeFixedChecksLocked}
          collapsible
          allCheckedToast={t("toast.wifeFixedAllChecked")}
          items={budget.wifeFixed}
          onChange={(items: ExpenseItem[]) => update("wifeFixed", items)}
          onMutate={(m) => mutateSection("wifeFixed", m)}
          footerLabel={t("month.wifeFixedRemaining")}
          sectionKey="wf"
          dragGroup="fixed"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "wifeFixed")}
          moveTargets={[{ label: `${t("common.husband")} · ${t("common.fixed")}`, onMove: (item) => moveItem(item, "wf", "husbandFixed") }]}
        />
      {/if}

      {#if !searchActive || matchedSections[4]}
        <ExpenseSection
          sectionId="section-5"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked || !canEditDaily}
          title={t("month.section5")}
          badge="○"
          icon="wallet"
          tone="blue"
          collapsible
          items={budget.husbandDailyFromSalary}
          highlightedQuery={searchQuery}
          withMethod
          methodDefault={DAILY_METHOD_DEFAULTS.husbandDailyFromSalary}
          withDate
          periodId={monthId}
          periodStart={activePeriodStart}
          periodEnd={activePeriodEnd}
          onChange={(items: ExpenseItem[]) => update("husbandDailyFromSalary", toDailyExpenses(items))}
          onMutate={(m) => mutateSection("husbandDailyFromSalary", m)}
          footerLabel={t("month.subtotalSalary")}
          footerValue={totals.husbandDailyFromSalaryTotal}
          footerPlan={{
            label: t("month.maxPlanned"),
            value: husbandSalaryPlan,
            toggle: showTransferReceived
              ? {
                  checked: budget.transferReceived ?? false,
                  label: t("month.transferReceived"),
                  hint: budget.transferReceived
                    ? undefined
                    : t("month.waitingTransfer", { amount: formatCurrency(pendingWifeToHusbandTransfer) }),
                  onChange: setTransferReceived
                }
              : undefined
          }}
          footerNote={{
            label: t("month.remainingMoney"),
            value: husbandSalaryRemaining
          }}
          footerPace={husbandPaceHint}
          sectionKey="hs"
          dragGroup="husband"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "husbandDailyFromSalary")}
          moveTargets={[{ label: `${t("common.husband")} · ${t("common.savings")}`, onMove: (item) => moveItem(item, "hs", "husbandDailyFromSavings") }]}
        />
      {/if}

      {#if !searchActive || matchedSections[5]}
        <ExpenseSection
          sectionId="section-6"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked || !canEditDaily}
          title={t("month.section6")}
          badge="↓"
          icon="savings"
          tone="blue"
          collapsible
          items={budget.husbandDailyFromSavings}
          highlightedQuery={searchQuery}
          withMethod
          methodDefault={DAILY_METHOD_DEFAULTS.husbandDailyFromSavings}
          withDate
          periodId={monthId}
          periodStart={activePeriodStart}
          periodEnd={activePeriodEnd}
          onChange={(items: ExpenseItem[]) => update("husbandDailyFromSavings", toDailyExpenses(items))}
          onMutate={(m) => mutateSection("husbandDailyFromSavings", m)}
          footerLabel={t("month.subtotalSavings")}
          footerValue={totals.husbandDailyFromSavingsTotal}
          sectionKey="hsv"
          dragGroup="husband"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "husbandDailyFromSavings")}
          moveTargets={[{ label: `${t("common.husband")} · ${t("common.salary")}`, onMove: (item) => moveItem(item, "hsv", "husbandDailyFromSalary") }]}
        />
      {/if}

      {#if !searchActive || matchedSections[6]}
        <ExpenseSection
          sectionId="section-7"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked || !canEditDaily}
          title={t("month.section7")}
          badge="○"
          icon="wallet"
          tone="rose"
          collapsible
          items={budget.wifeDailyFromSalary}
          highlightedQuery={searchQuery}
          withMethod
          methodDefault={DAILY_METHOD_DEFAULTS.wifeDailyFromSalary}
          withDate
          periodId={monthId}
          periodStart={activePeriodStart}
          periodEnd={activePeriodEnd}
          onChange={(items: ExpenseItem[]) => update("wifeDailyFromSalary", toDailyExpenses(items))}
          onMutate={(m) => mutateSection("wifeDailyFromSalary", m)}
          footerLabel={t("month.subtotalSalary")}
          footerValue={totals.wifeDailyFromSalaryTotal}
          footerPlan={{
            label: t("month.maxPlanned"),
            value: totals.equalSplitAmount
          }}
          footerNote={{
            label: t("month.remainingMoney"),
            value: wifeSalaryRemaining
          }}
          footerPace={wifePaceHint}
          sectionKey="ws"
          dragGroup="wife"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "wifeDailyFromSalary")}
          moveTargets={[{ label: `${t("common.wife")} · ${t("common.savings")}`, onMove: (item) => moveItem(item, "ws", "wifeDailyFromSavings") }]}
        />
      {/if}

      {#if !searchActive || matchedSections[7]}
        <ExpenseSection
          sectionId="section-8"
          confirmChanges={!isActiveMonth}
          readOnly={isLocked || !canEditDaily}
          title={t("month.section8")}
          badge="↓"
          icon="savings"
          tone="rose"
          collapsible
          items={budget.wifeDailyFromSavings}
          highlightedQuery={searchQuery}
          withMethod
          methodDefault={DAILY_METHOD_DEFAULTS.wifeDailyFromSavings}
          withDate
          periodId={monthId}
          periodStart={activePeriodStart}
          periodEnd={activePeriodEnd}
          onChange={(items: ExpenseItem[]) => update("wifeDailyFromSavings", toDailyExpenses(items))}
          onMutate={(m) => mutateSection("wifeDailyFromSavings", m)}
          footerLabel={t("month.subtotalSavings")}
          footerValue={totals.wifeDailyFromSavingsTotal}
          sectionKey="wsv"
          dragGroup="wife"
          onExternalDrop={(item, fromKey) => void moveItem(item, fromKey, "wifeDailyFromSavings")}
          moveTargets={[{ label: `${t("common.wife")} · ${t("common.salary")}`, onMove: (item) => moveItem(item, "wsv", "wifeDailyFromSalary") }]}
        />
      {/if}
    </div>

    {#if searchActive && firstMatchedIndex === -1}
      <div class="search-empty" in:fade={motionFade(MOTION.base)}>
        <span class="search-empty-icon">⌕</span>
        <h3>{t("month.searchEmpty")}</h3>
        <p>“{searchQuery}”</p>
      </div>
    {/if}

    {#if searchActive}
      <div class="clear-filter-row" in:fade={motionFade(MOTION.fast)}>
        <button
          type="button"
          class="clear-filter-btn"
          onclick={() => (searchQuery = "")}
        >
          <svg
            viewBox="0 0 24 24"
            class="clear-filter-icon"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
          {t("month.clearFilter")}
        </button>
      </div>
    {/if}
  {/if}

  <MonthSectionNav
    {showSectionNav}
    {navLoading}
    {isActiveMonth}
    {navMonthLabel}
    periodLabel={displayPeriod}
    {canGoPrevious}
    {canGoNext}
    sections={visibleItemsPerSection.map((s) => ({ key: s.key, title: s.title }))}
    onToggleMenu={() => (showSectionNav = !showSectionNav)}
    onCloseMenu={() => (showSectionNav = false)}
    onGoToSection={goToSection}
    onGoPrev={() => goToMonth(prevMonthId)}
    onGoNext={() => goToMonth(nextMonthId)}
  />
</div>

<style>
  .page { display: flex; flex-direction: column; gap: 1.5rem; width: 100%; max-width: 100%; min-width: 0; overflow-x: hidden; }
  @supports (overflow-x: clip) { .page { overflow-x: clip; } }

  .page-header { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; padding-bottom: 1.25rem; border-bottom: 1px solid var(--surface-border); }
  .header-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; min-width: 0; }
  .back-btn { display: flex; align-items: center; gap: 0.35rem; text-decoration: none; color: var(--text-tertiary); font-size: 0.85rem; font-weight: 500; padding: 0.4rem 0.75rem; border-radius: var(--radius-sm); transition: color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out), transform var(--dur-base) var(--ease-out); }
  .back-btn:hover { color: var(--text-primary); background: var(--bg-muted); transform: translateX(-3px); }
  .header-meta { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-width: 0; }
  .header-titleblock { display: flex; flex: 1 1 auto; flex-direction: column; gap: 0.1rem; min-width: 0; }
  .period-skel-row { display: flex; align-items: center; gap: 0.45rem; }
  .page-title { font-size: 1.55rem; letter-spacing: -0.02em; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .header-actions { display: flex; flex: 0 0 auto; justify-content: flex-end; }
  .upcoming-daily-notice { margin: 0; padding: 0.75rem 1rem; font-size: 0.8rem; color: var(--text-secondary); background: var(--accent-gold-light); border: 1px solid var(--accent-gold); border-radius: var(--radius-md); }
  .header-side { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
  .header-side :global(.search-bar),
  .header-side :global(.search-bar-input) { min-width: 0; }
  .save-state { font-size: 0.72rem; font-weight: 600; color: var(--text-tertiary); transition: color var(--dur-base) var(--ease-out); }
  .save-state.saving { color: var(--accent-gold-ink); animation: pulse 1.2s var(--ease-in-out) infinite; }

  .lock-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 0.45rem;
    padding: 0.55rem 1rem; font-size: 0.8rem; font-weight: 700;
    color: var(--accent-gold-ink); background: var(--accent-gold-light);
    border: 1px solid color-mix(in srgb, var(--accent-gold) 28%, transparent);
    border-radius: var(--radius-pill); box-shadow: var(--shadow-sm); cursor: pointer;
    transition: background var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out), transform var(--dur-base) var(--ease-spring), box-shadow var(--dur-fast) var(--ease-out);
  }
  .lock-btn svg { width: 15px; height: 15px; flex-shrink: 0; }
  .lock-btn.unlocking { color: var(--accent-teal); background: var(--accent-teal-light); border-color: color-mix(in srgb, var(--accent-teal) 30%, transparent); }
  @media (hover: hover) {
    .lock-btn:hover { background: color-mix(in srgb, var(--accent-gold) 20%, transparent); border-color: var(--accent-gold); transform: translateY(-1px); box-shadow: var(--shadow-md); }
    .lock-btn.unlocking:hover { background: color-mix(in srgb, var(--accent-teal) 18%, transparent); border-color: var(--accent-teal); }
  }
  .lock-btn:active { transform: scale(0.97); }
  .lock-btn:focus-visible { outline: var(--focus-outline); outline-offset: 2px; }
  .lock-notice {
    display: flex; align-items: center; flex-wrap: wrap; gap: 0.75rem 1rem;
    padding: 1rem 1.25rem; background: var(--accent-gold-light);
    border: 1px solid color-mix(in srgb, var(--accent-gold) 30%, transparent);
    border-radius: var(--radius-md);
  }
  .lock-notice-copy { flex: 1 1 16rem; min-width: 0; }
  .lock-notice strong { font-size: 0.9rem; color: var(--text-primary); }
  .lock-notice p { margin: 0.15rem 0 0; color: var(--text-secondary); font-size: var(--fs-body); }
  .lock-notice .lock-btn { flex-shrink: 0; }

  .sections { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; min-width: 0; align-items: start; }

  .section-skeleton { background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm); }
  .section-skeleton-head { display: flex; align-items: center; gap: 0.65rem; padding: 0.85rem 1.25rem; border-bottom: 1px solid var(--surface-border); }
  .section-skeleton-row { display: flex; align-items: center; justify-content: space-between; gap: 0.85rem; padding: 0.7rem 1.25rem; border-bottom: 1px solid var(--bg-muted); }
  .section-skeleton-row:last-child { border-bottom: none; }
  .section-skeleton-left { display: flex; align-items: center; gap: 0.6rem; flex: 1; min-width: 0; }
  .section-skeleton-name { display: flex; align-items: center; flex-wrap: wrap; gap: 0.45rem; flex: 1; min-width: 0; }
  .section-skeleton-right { display: flex; align-items: center; gap: 0.6rem; flex-shrink: 0; }
  .section-skeleton-footer {
    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
    padding: 0.7rem 1.25rem; background: var(--bg-muted);
    border-top: 1px solid var(--surface-border);
    border-left: 4px solid var(--surface-border);
  }
  .section-skeleton-footer-stats { display: flex; align-items: baseline; gap: 0.6rem; }
  .section-skeleton-note {
    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
    padding: 0.55rem 1.25rem; border-top: 1px solid var(--surface-border);
    background: var(--bg-muted);
  }
  .section-skeleton-note.plan { background: transparent; border-top-style: dashed; }
  .section-skeleton-note-copy { display: flex; flex-direction: column; gap: 0.12rem; }

  .search-empty {
    display: flex; flex-direction: column; align-items: center; gap: 0.4rem;
    text-align: center; padding: 3.5rem 2rem; background: var(--surface);
    border: 1px dashed var(--surface-border); border-radius: var(--radius-lg);
  }
  .search-empty-icon { font-size: 2rem; color: var(--text-tertiary); }
  .search-empty h3 { font-size: 1rem; font-weight: 700; }
  .search-empty p { font-size: 0.85rem; color: var(--text-tertiary); overflow-wrap: anywhere; }

  .clear-filter-row { display: flex; justify-content: center; margin-top: 1.25rem; }
  .clear-filter-btn {
    display: inline-flex; align-items: center; gap: 0.45rem;
    padding: 0.6rem 1.15rem; border-radius: var(--radius-pill);
    border: 1px solid var(--surface-border); background: var(--surface);
    color: var(--text-secondary); font-size: 0.82rem; font-weight: 600;
    cursor: pointer; box-shadow: var(--shadow-sm);
    transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out);
  }
  .clear-filter-btn:hover { background: var(--accent-gold-light); color: var(--text-primary); border-color: var(--accent-gold); }
  .clear-filter-icon { width: 1rem; height: 1rem; flex-shrink: 0; }

  @media (max-width: 1000px) {
    .sections { grid-template-columns: 1fr; }
  }

  @media (max-width: 768px) {
    .page { padding-bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px)); }
    .header-meta { gap: 0.75rem; }
    .header-actions > button { padding: 0.5rem 0.8rem; }
    .section-skeleton-footer.stackable { flex-direction: column; align-items: flex-start; gap: 0.4rem; padding-top: 0.8rem; padding-bottom: 0.85rem; }
    .back-text { display: none; }
    .back-btn { padding: 0.4rem 0.5rem; font-size: 1rem; }
    .save-state { display: none; }
    .page-title { font-size: 1.3rem; }
  }

  @media (max-width: 640px) {
    .section-skeleton-row { padding: 0.7rem 1rem; gap: 0.6rem; }
    .section-skeleton-right { gap: 0.5rem; }
  }
</style>
