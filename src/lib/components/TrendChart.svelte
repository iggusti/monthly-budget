<script lang="ts">
  import {
    buildTrendSeries,
    computeLinePoints,
    lineAreaPath,
    linePolylinePoints,
    readTrendMode,
    saveTrendMode,
    type TrendChartMode
  } from "#lib/trend";
  import { formatCurrency, type MonthBudget } from "#lib/types";
  import { monthLabel } from "#lib/period";
  import { lang, t } from "#lib/i18n.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  interface Props {
    budgets: readonly MonthBudget[];
    loading?: boolean;
  }

  let { budgets, loading = false }: Props = $props();

  let mode = $state<TrendChartMode>(readTrendMode());

  function selectMode(next: TrendChartMode): void {
    if (mode === next) return;
    mode = next;
    saveTrendMode(next);
  }

  const locale = $derived(lang.value === "id" ? "id-ID" : "en-US");
  const series = $derived(buildTrendSeries(budgets, 6));
  const maxTotal = $derived(
    Math.max(...series.map((point) => Math.max(point.totalIncome, point.totalExpense)), 1)
  );
  const linePoints = $derived(computeLinePoints(series, maxTotal));
  const incomeLine = $derived(linePolylinePoints(linePoints, "income"));
  const expenseLine = $derived(linePolylinePoints(linePoints, "expense"));
  const incomeArea = $derived(lineAreaPath(linePoints, "income"));
  const expenseArea = $derived(lineAreaPath(linePoints, "expense"));

  function shortMonth(id: string): string {
    const [year, month] = id.split("-").map(Number);
    const end = new Date(year, month || 1, 24);
    return end.toLocaleDateString(locale, { month: "short" });
  }

  function compactAmount(value: number): string {
    if (!value) return "0";
    return new Intl.NumberFormat(lang.value, {
      notation: "compact",
      maximumFractionDigits: value >= 1_000_000 ? 1 : 0
    }).format(value);
  }

  const SKELETON_BARS: [number, number][] = [
    [0.72, 0.56],
    [0.84, 0.68],
    [0.78, 0.6],
    [0.92, 0.74],
    [0.88, 0.64],
    [0.95, 0.7]
  ];

  const SKELETON_INCOME_POLYLINE = SKELETON_BARS.map(
    ([inc], i) => `${(((i + 0.5) / SKELETON_BARS.length) * 100).toFixed(2)},${((1 - inc) * 100).toFixed(2)}`
  ).join(" ");
  const SKELETON_EXPENSE_POLYLINE = SKELETON_BARS.map(
    ([, exp], i) => `${(((i + 0.5) / SKELETON_BARS.length) * 100).toFixed(2)},${((1 - exp) * 100).toFixed(2)}`
  ).join(" ");
</script>

{#if loading}
  <section class="trend-card" aria-hidden="true">
    <div class="trend-head">
      <div class="trend-head-copy">
        <Skeleton width="175px" height="1.35rem" />
        <Skeleton width="230px" height="1.14rem" style="margin-top:0.15rem;" />
      </div>
      <div class="trend-legend">
        {#each mode === "line" ? [64, 72] : [64, 48, 56, 72] as w}
          <span class="legend-chip">
            <Skeleton width="9px" height="9px" radius="3px" />
            <Skeleton width="{w}px" height="1.05rem" />
          </span>
        {/each}
      </div>
    </div>

    {#if mode === "line"}
      <div class="trend-line-wrap">
        <div class="trend-line-overlay">
          <div class="trend-grid-line"></div>
          <svg class="trend-line-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points={SKELETON_INCOME_POLYLINE} fill="none" stroke="var(--skeleton-base)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            <polyline points={SKELETON_EXPENSE_POLYLINE} fill="none" stroke="var(--skeleton-base)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
          </svg>
        </div>
        <div class="trend-plot line">
          {#each SKELETON_BARS as [inc, exp]}
            <div class="trend-col line-col">
              <div class="trend-line-track">
                <div class="line-dot-skel" style:bottom={`${inc * 100}%`}>
                  <Skeleton width="28px" height="0.72rem" style="position:absolute;bottom:calc(100% + 0.35rem);left:50%;transform:translateX(-50%);" />
                  <Skeleton circle size={9} />
                </div>
                <div class="line-dot-skel" style:bottom={`${exp * 100}%`}>
                  <Skeleton width="28px" height="0.72rem" style="position:absolute;top:calc(100% + 0.35rem);left:50%;transform:translateX(-50%);" />
                  <Skeleton circle size={9} />
                </div>
              </div>
              <Skeleton width="26px" height="1.08rem" />
            </div>
          {/each}
        </div>
      </div>
    {:else}
      <div class="trend-plot">
        {#each SKELETON_BARS as [inc, exp]}
          <div class="trend-col">
            <div class="trend-bars">
              <div class="trend-bar-track">
                <div class="trend-bar-skel" style:height={`${inc * 100}%`}>
                  <Skeleton width="28px" height="0.72rem" style="position:absolute;bottom:calc(100% + 0.18rem);left:50%;transform:translateX(-50%);" />
                  <Skeleton width="100%" height="100%" radius="5px 5px 0 0" />
                </div>
              </div>
              <div class="trend-bar-track">
                <div class="trend-bar-skel" style:height={`${exp * 100}%`}>
                  <Skeleton width="28px" height="0.72rem" style="position:absolute;bottom:calc(100% + 0.18rem);left:50%;transform:translateX(-50%);" />
                  <Skeleton width="100%" height="100%" radius="5px 5px 0 0" />
                </div>
              </div>
            </div>
            <Skeleton width="26px" height="1.08rem" />
          </div>
        {/each}
      </div>
    {/if}

    <div class="trend-footer">
      <Skeleton width="128px" height="30px" radius="var(--radius-pill)" />
    </div>
  </section>
{:else if series.length >= 2}
  <section class="trend-card" aria-label={t("dashboard.trendTitle")}>
    <div class="trend-head">
      <div>
        <h2 class="trend-title">{t("dashboard.trendTitle")}</h2>
        <p class="trend-sub">{t("dashboard.trendSub", { n: series.length })}</p>
      </div>
      <div class="trend-legend" aria-hidden="true">
        {#if mode === "line"}
          <span class="legend-chip"><span class="dot income"></span>{t("dashboard.trendIncome")}</span>
          <span class="legend-chip"><span class="dot expense"></span>{t("dashboard.expense")}</span>
        {:else}
          <span class="legend-chip"><span class="dot income"></span>{t("dashboard.trendIncome")}</span>
          <span class="legend-chip"><span class="dot fixed"></span>{t("dashboard.trendFixed")}</span>
          <span class="legend-chip"><span class="dot salary"></span>{t("dashboard.trendSalary")}</span>
          <span class="legend-chip"><span class="dot savings"></span>{t("dashboard.trendSavings")}</span>
        {/if}
      </div>
    </div>

    {#if mode === "line"}
      <div class="trend-line-wrap">
        <div class="trend-line-overlay" aria-hidden="true">
          <div class="trend-grid-line"></div>
          <svg class="trend-line-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="trend-income-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--accent-teal)" stop-opacity="0.18" />
                <stop offset="100%" stop-color="var(--accent-teal)" stop-opacity="0" />
              </linearGradient>
              <linearGradient id="trend-expense-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--accent-rose)" stop-opacity="0.14" />
                <stop offset="100%" stop-color="var(--accent-rose)" stop-opacity="0" />
              </linearGradient>
            </defs>
            <path d={incomeArea} fill="url(#trend-income-grad)" />
            <path d={expenseArea} fill="url(#trend-expense-grad)" />
            <polyline
              points={incomeLine}
              fill="none"
              stroke="var(--accent-teal)"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              vector-effect="non-scaling-stroke"
            />
            <polyline
              points={expenseLine}
              fill="none"
              stroke="var(--accent-rose)"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              vector-effect="non-scaling-stroke"
            />
          </svg>
        </div>

        <div class="trend-plot line">
          {#each linePoints as point (point.id)}
            <a
              href="/month/{point.id}"
              class="trend-col line-col"
              title={`${monthLabel(point.id, locale)} — ${t("dashboard.trendIncome")}: ${formatCurrency(point.totalIncome)} · ${t("dashboard.expense")}: ${formatCurrency(point.totalExpense)}`}
            >
              <div class="trend-line-track">
                <span class="line-dot income" style:bottom={`${point.incomePct}%`}></span>
                <span class="line-dot expense" style:bottom={`${point.expensePct}%`}></span>
                <span class="line-val income {point.incomePlacement}" style:bottom={`${point.incomePct}%`}>
                  <span class="currency-prefix">Rp </span>{compactAmount(point.totalIncome)}
                </span>
                <span class="line-val expense {point.expensePlacement}" style:bottom={`${point.expensePct}%`}>
                  <span class="currency-prefix">Rp </span>{compactAmount(point.totalExpense)}
                </span>
              </div>
              <span class="trend-label">{shortMonth(point.id)}</span>
            </a>
          {/each}
        </div>
      </div>
    {:else}
      <div class="trend-plot">
        {#each series as point (point.id)}
          {@const incomeHeight = (point.totalIncome / maxTotal) * 100}
          {@const expenseHeight = (point.totalExpense / maxTotal) * 100}
          {@const fixedShare = point.totalExpense ? (point.fixedTotal / point.totalExpense) * 100 : 0}
          {@const salaryShare = point.totalExpense ? (point.salaryTotal / point.totalExpense) * 100 : 0}
          {@const savingsShare = point.totalExpense ? (point.savingsTotal / point.totalExpense) * 100 : 0}
          <a
            href="/month/{point.id}"
            class="trend-col"
            title={`${monthLabel(point.id, locale)} — ${t("dashboard.trendIncome")}: ${formatCurrency(point.totalIncome)} · ${t("dashboard.expense")}: ${formatCurrency(point.totalExpense)}`}
          >
            <div class="trend-bars">
              <div class="trend-bar-track">
                <div class="trend-bar income" style:height={`${incomeHeight}%`}>
                  <span class="trend-bar-val income">
                    <span class="currency-prefix">Rp </span>{compactAmount(point.totalIncome)}
                  </span>
                </div>
              </div>
              <div class="trend-bar-track">
                <div class="trend-bar expense" style:height={`${expenseHeight}%`}>
                  <span class="trend-bar-val expense">
                    <span class="currency-prefix">Rp </span>{compactAmount(point.totalExpense)}
                  </span>
                  <div class="trend-seg-stack">
                    {#if savingsShare > 0}
                      <div class="seg savings" style:height={`${savingsShare}%`}></div>
                    {/if}
                    {#if salaryShare > 0}
                      <div class="seg salary" style:height={`${salaryShare}%`}></div>
                    {/if}
                    {#if fixedShare > 0}
                      <div class="seg fixed" style:height={`${fixedShare}%`}></div>
                    {/if}
                  </div>
                </div>
              </div>
            </div>
            <span class="trend-label">{shortMonth(point.id)}</span>
          </a>
        {/each}
      </div>
    {/if}

    <div class="trend-footer">
      <div class="trend-mode-switch" role="group" aria-label={t("dashboard.trendModeLabel")}>
        <button
          type="button"
          class="mode-btn"
          class:active={mode === "bar"}
          aria-pressed={mode === "bar"}
          onclick={() => selectMode("bar")}
        >
          <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
            <rect x="2" y="7" width="3" height="7" rx="1" />
            <rect x="6.5" y="3" width="3" height="11" rx="1" />
            <rect x="11" y="5" width="3" height="9" rx="1" />
          </svg>
          <span>{t("dashboard.trendModeBar")}</span>
        </button>
        <button
          type="button"
          class="mode-btn"
          class:active={mode === "line"}
          aria-pressed={mode === "line"}
          onclick={() => selectMode("line")}
        >
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="2,11.5 6,7.5 9.5,9.5 14,4" />
            <circle cx="2" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="6" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="9.5" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
            <circle cx="14" cy="4" r="1.2" fill="currentColor" stroke="none" />
          </svg>
          <span>{t("dashboard.trendModeLine")}</span>
        </button>
      </div>
    </div>
  </section>
{/if}

<style>
  .trend-card {
    background: var(--surface);
    border: 1px solid var(--surface-border);
    border-radius: var(--radius-lg);
    padding: 1.25rem 1.5rem;
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .trend-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.65rem 1rem;
  }
  .trend-head-copy { display: flex; flex-direction: column; }
  .trend-title {
    font-family: var(--font-sans);
    font-size: 0.9rem;
    font-weight: 800;
    color: var(--text-primary);
  }
  .trend-sub {
    font-size: 0.76rem;
    color: var(--text-tertiary);
    margin-top: 0.15rem;
  }
  .trend-footer {
    display: flex;
    justify-content: center;
    padding-top: 0.1rem;
  }
  .trend-mode-switch {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-pill);
    background: var(--bg-muted);
    border: 1px solid var(--surface-border);
  }
  .mode-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.24rem 0.6rem;
    border-radius: var(--radius-pill);
    font-size: var(--fs-caption);
    font-weight: 700;
    color: var(--text-tertiary);
    background: transparent;
    transition: color var(--dur-fast) var(--ease-out), background var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out);
  }
  .mode-btn:hover { color: var(--text-secondary); }
  .mode-btn:focus-visible { outline: var(--focus-outline); outline-offset: 2px; }
  .mode-btn.active {
    background: var(--surface);
    color: var(--text-primary);
    box-shadow: var(--shadow-sm);
  }

  .trend-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.9rem;
  }
  .legend-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 3px;
  }
  .dot.income { background: var(--accent-teal); }
  .dot.expense { background: var(--accent-rose); }
  .dot.fixed { background: var(--accent-blue); }
  .dot.salary { background: var(--accent-gold); }
  .dot.savings { background: var(--accent-rose); }

  .trend-plot {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 0.5rem;
    padding-top: 1.35rem;
  }
  .trend-plot.line {
    gap: 0;
    padding-top: 0;
  }
  .trend-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    text-decoration: none;
    color: inherit;
    padding: 0.25rem 0.15rem;
    border-radius: var(--radius-sm);
    transition: background var(--dur-fast) var(--ease-out);
  }
  .trend-col.line-col {
    padding: 0 0.15rem 0.25rem;
  }
  .trend-col:hover {
    background: var(--bg-muted);
  }
  .trend-bars {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 1.15rem;
    height: 122px;
    width: 100%;
    border-bottom: 1px solid var(--surface-border);
  }
  .trend-bar-track {
    height: 100%;
    width: 24px;
    display: flex;
    align-items: flex-end;
  }
  .trend-bar,
  .trend-bar-skel {
    position: relative;
    width: 100%;
    min-height: 3px;
    border-radius: 5px 5px 0 0;
  }
  .trend-bar {
    transition: height var(--dur-slow) var(--ease-out);
  }
  .trend-bar.income {
    background: var(--accent-teal);
  }
  .trend-bar.expense {
    display: flex;
    flex-direction: column;
  }
  .trend-seg-stack {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    border-radius: 5px 5px 0 0;
    overflow: hidden;
  }
  .seg.fixed { background: var(--accent-blue); }
  .seg.salary { background: var(--accent-gold); }
  .seg.savings { background: var(--accent-rose); }

  .trend-bar-val {
    position: absolute;
    bottom: calc(100% + 0.18rem);
    left: 50%;
    transform: translateX(-50%);
    font-size: 0.62rem;
    font-weight: 700;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .trend-bar-val.income { color: var(--accent-teal); }
  .trend-bar-val.expense { color: var(--text-secondary); }

  .trend-line-wrap {
    position: relative;
    padding-top: 1.7rem;
  }
  .trend-line-overlay {
    position: absolute;
    top: 1.7rem;
    left: 0;
    right: 0;
    height: 122px;
    pointer-events: none;
    z-index: var(--z-raised);
  }
  .trend-grid-line {
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    border-top: 1px dashed var(--surface-border);
    opacity: 0.7;
  }
  .trend-line-svg {
    width: 100%;
    height: 100%;
    display: block;
    overflow: visible;
  }
  .trend-line-track {
    position: relative;
    width: 100%;
    height: 122px;
    border-bottom: 1px solid var(--surface-border);
  }
  .line-dot {
    position: absolute;
    left: 50%;
    width: 9px;
    height: 9px;
    border-radius: var(--radius-circle);
    border: 2px solid var(--surface);
    transform: translate(-50%, 50%);
    z-index: var(--z-raised);
    transition: transform var(--dur-fast) var(--ease-spring);
  }
  .line-dot.income { background: var(--accent-teal); }
  .line-dot.expense { background: var(--accent-rose); }
  .trend-col:hover .line-dot {
    transform: translate(-50%, 50%) scale(1.25);
  }
  .line-dot-skel {
    position: absolute;
    left: 50%;
    transform: translate(-50%, 50%);
    z-index: var(--z-raised);
  }
  .line-val {
    position: absolute;
    left: 50%;
    z-index: var(--z-raised);
    font-size: 0.62rem;
    font-weight: 700;
    line-height: 1;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
    padding: 0 2px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--surface) 84%, transparent);
  }
  .line-val.income { color: var(--accent-teal); }
  .line-val.expense { color: var(--accent-rose-ink); }
  .line-val.above { transform: translate(-50%, -0.45rem); }
  .line-val.below { transform: translate(-50%, calc(100% + 0.45rem)); }
  .line-val.above-high { transform: translate(-50%, -1.35rem); }

  .trend-label {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text-secondary);
  }

  @media (max-width: 640px) {
    .trend-card { padding: 1rem 0.9rem; }
    .trend-plot { gap: 0.2rem; padding-top: 1.15rem; }
    .trend-plot.line { gap: 0; padding-top: 0; }
    .trend-col { padding: 0.25rem 0.05rem; }
    .trend-col.line-col { padding: 0 0.05rem 0.25rem; }
    .trend-bars { height: 98px; gap: 0.65rem; }
    .trend-line-wrap { padding-top: 1.45rem; }
    .trend-line-overlay,
    .trend-line-track { height: 98px; }
    .trend-line-overlay { top: 1.45rem; }
    .trend-bar-track { width: 14px; }
    .trend-bar-val,
    .line-val { font-size: 0.52rem; }
    .currency-prefix { display: none; }
  }
</style>
