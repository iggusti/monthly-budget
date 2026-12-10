<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import { MOTION, motionFade, motionFly } from "#lib/motion";
  import { formatCurrency } from "#lib/types";
  import { splitEmphasis } from "#lib/emphasis";
  import { lang, t } from "#lib/i18n.svelte";
  import BadgeIcon from "#lib/components/BadgeIcon.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  interface ChartBar {
    key: string;
    label: string;
    husband: number;
    wife: number;
    total: number;
    combined?: boolean;
  }

  interface Props {
    loading?: boolean;
    incomeBars?: ChartBar[];
    expenseBars?: ChartBar[];
    totalIncome?: number;
    husbandIncome?: number;
    wifeIncome?: number;
    totalExpense?: number;
    totalFixedExpenses?: number;
    balanceAfterFixed?: number;
    dailyFromSalaryTotal?: number;
    dailyFromSavingsTotal?: number;
    isNarrow?: boolean;
  }

  let {
    loading = false,
    incomeBars = [],
    expenseBars = [],
    totalIncome = 0,
    husbandIncome = 0,
    wifeIncome = 0,
    totalExpense = 0,
    totalFixedExpenses = 0,
    balanceAfterFixed = 0,
    dailyFromSalaryTotal = 0,
    dailyFromSavingsTotal = 0,
    isNarrow = false
  }: Props = $props();

  let activeBars = $state<{ income: string | null; expense: string | null }>({ income: null, expense: null });
  let mobileChart = $state<"expense" | "income">("expense");
  let hasSwitchedTab = $state(false);

  const SKELETON_CHARTS = [
    {
      kind: "income" as const,
      h: [0.9, 0.58, 0.39],
      labels: [
        { desktop: 1, mobile: 1 },
        { desktop: 1, mobile: 1 },
        { desktop: 1, mobile: 1 }
      ]
    },
    {
      kind: "expense" as const,
      h: [0.89, 0.7, 0.53, 0.37, 0.24],
      labels: [
        { desktop: 3, mobile: 4 },
        { desktop: 2, mobile: 3 },
        { desktop: 1, mobile: 1 },
        { desktop: 1, mobile: 2 },
        { desktop: 1, mobile: 2 }
      ]
    }
  ];

  const incomeMax = $derived(Math.max(totalIncome, 1));
  const expenseMax = $derived(Math.max(...expenseBars.map((b) => b.total), 1));

  function toggleBar(chart: "income" | "expense", key: string): void {
    activeBars[chart] = activeBars[chart] === key ? null : key;
  }

  function selectMobileChart(tab: "expense" | "income"): void {
    if (mobileChart === tab) return;
    hasSwitchedTab = true;
    mobileChart = tab;
  }

  function formatCompactIDR(value: number): string {
    if (!value) return "Rp 0";
    const compact = new Intl.NumberFormat(lang.value, {
      notation: "compact",
      maximumFractionDigits: 1
    }).format(value);
    return `Rp ${compact}`;
  }

  function formatInBarIDR(value: number): string {
    if (!value) return "Rp 0";
    const compact = new Intl.NumberFormat(lang.value, {
      notation: "compact",
      maximumFractionDigits: value >= 1_000_000 ? 0 : 1
    }).format(value);
    return `Rp ${compact}`;
  }
</script>

<div class="chart-slot">
{#if loading}
  <div class="chart-section" aria-hidden="true" out:fade={motionFade(MOTION.fast)}>
    <div class="chart-header">
      <Skeleton width="180px" height="1.35rem" />
      <div class="chart-tabs-skel">
        <Skeleton width="70px" height="2.125rem" radius="var(--radius-pill)" />
      </div>
    </div>
    <div class="charts-grid">
      {#each SKELETON_CHARTS as chart}
        <div class="bar-chart" class:mobile-hidden={chart.kind !== "expense"}>
          <div class="bar-chart-head">
            <Skeleton width="52%" height="1.31rem" />
            <Skeleton width="84px" height="1.52rem" />
          </div>
          <div class="bar-chart-plot">
            {#each chart.h as barHeight}
              <div class="bar-col">
                <div class="bar-col-track">
                  <div class="bar-stack-skel" style:height={`${barHeight * 100}%`}>
                    <Skeleton width="38px" height="var(--bar-val-skel-h, 0.88rem)" style="position:absolute;bottom:calc(100% + 0.15rem);left:50%;transform:translateX(-50%);max-width:100%;" />
                    <Skeleton width="100%" height="100%" radius="8px 8px 0 0" />
                  </div>
                </div>
              </div>
            {/each}
          </div>
          <div class="bar-chart-labels">
            {#each chart.labels as labelSpec}
              <div class="bar-label-skeleton">
                {#each Array(labelSpec.mobile) as _, lineIndex}
                  <div class="bar-label-line" class:extra={lineIndex >= labelSpec.desktop}>
                    <Skeleton width={lineIndex === labelSpec.mobile - 1 && labelSpec.mobile > 1 ? "64%" : "90%"} height="var(--bar-label-skeleton-line)" style="margin:0 auto;max-width:60px;" />
                  </div>
                {/each}
              </div>
            {/each}
          </div>
          <div class="bar-legend">
            <span class="legend-chip">
              <Skeleton width="12px" height="12px" radius="4px" />
              <Skeleton width="38px" height="1.14rem" />
            </span>
            <span class="legend-chip">
              <Skeleton width="12px" height="12px" radius="4px" />
              <Skeleton width="34px" height="1.14rem" />
            </span>
          </div>
        </div>
      {/each}
    </div>
    <div class="chart-note">
      <Skeleton circle size={18} />
      <div class="chart-note-body" style="flex:1;">
        {#each [[100, 92, 64], [100, 96, 88, 58], [100, 90, 52]] as lineWidths}
          <div class="chart-note-lines">
            {#each lineWidths as width, lineIndex}
              <div class="chart-note-line" class:extra={lineIndex > 0}>
                <Skeleton width="{width}%" height="var(--chart-note-skel-h, 1.31rem)" />
              </div>
            {/each}
          </div>
        {/each}
      </div>
    </div>
  </div>
{:else}
  <div class="chart-section" in:fly={motionFly(10, MOTION.slow, 70)}>
    <div class="chart-header">
      <span class="chart-title">{t("month.chartTitle")}</span>
      <div class="chart-tabs" role="group" aria-label={t("month.chartTabsAria")}>
        <span
          class="chart-tab-indicator"
          class:right={mobileChart === "expense"}
          aria-hidden="true"
        ></span>
        <button
          type="button"
          class="chart-tab"
          class:active={mobileChart === "income"}
          aria-pressed={mobileChart === "income"}
          aria-label={t("month.chartTabIncome")}
          title={t("month.chartTabIncome")}
          onclick={() => selectMobileChart("income")}
        >
          <BadgeIcon name="income" />
        </button>
        <button
          type="button"
          class="chart-tab"
          class:active={mobileChart === "expense"}
          aria-pressed={mobileChart === "expense"}
          aria-label={t("month.chartTabExpense")}
          title={t("month.chartTabExpense")}
          onclick={() => selectMobileChart("expense")}
        >
          <BadgeIcon name="fixed" />
        </button>
      </div>
    </div>

    <div class="charts-grid">
      <div class="bar-chart" class:mobile-hidden={mobileChart !== "income"} class:tab-switched={hasSwitchedTab}>
        <div class="bar-chart-head">
          <span class="bar-chart-title">{t("month.chartIncomeTitle")}</span>
          <span class="bar-chart-total">{formatCurrency(totalIncome)}</span>
        </div>
        <div class="bar-chart-plot" aria-label={t("month.chartIncomeAria")}>
          {#each incomeBars as bar, i (bar.key)}
            <div
              class="bar-col"
              class:combined={bar.combined}
              style:--bar-index={i}
              role="button"
              tabindex="0"
              aria-pressed={activeBars.income === `income-${i}`}
              aria-label={`${bar.label}: ${t("common.husband")} ${formatCurrency(bar.husband)}, ${t("common.wife")} ${formatCurrency(bar.wife)}, ${t("common.total")} ${formatCurrency(bar.total)}`}
              onclick={() => toggleBar("income", `income-${i}`)}
              onkeydown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  toggleBar("income", `income-${i}`);
                }
              }}
            >
              <div class="bar-col-track">
                <div class="bar-stack" style:height={`${(bar.total / incomeMax) * 100}%`}>
                  <span class="bar-value">{isNarrow ? formatCompactIDR(bar.total) : formatCurrency(bar.total)}</span>
                  <div class="bar-fill">
                    <div class="bar-seg blue" style:height={`${bar.total ? (bar.husband / bar.total) * 100 : 0}%`} title={`${t("common.husband")}: ${formatCurrency(bar.husband)}`}>
                      {#if bar.husband > 0 && bar.wife > 0}
                        <span class="bar-seg-value">{formatInBarIDR(bar.husband)}</span>
                      {/if}
                    </div>
                    <div class="bar-seg rose" style:height={`${bar.total ? (bar.wife / bar.total) * 100 : 0}%`} title={`${t("common.wife")}: ${formatCurrency(bar.wife)}`}>
                      {#if bar.husband > 0 && bar.wife > 0}
                        <span class="bar-seg-value">{formatInBarIDR(bar.wife)}</span>
                      {/if}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
        <div class="bar-chart-labels">
          {#each incomeBars as bar, i (bar.key)}
            <span class="bar-label" class:combined={bar.combined} style:--bar-index={i}>{bar.label}</span>
          {/each}
        </div>
        <div class="bar-legend animate-stagger">
          <span class="legend-chip"><span class="legend-dot blue"></span>{t("common.husband")}</span>
          <span class="legend-chip"><span class="legend-dot rose"></span>{t("common.wife")}</span>
        </div>
      </div>

      <div class="bar-chart" class:mobile-hidden={mobileChart !== "expense"} class:tab-switched={hasSwitchedTab}>
        <div class="bar-chart-head">
          <span class="bar-chart-title">{t("month.chartExpenseTitle")}</span>
          <span class="bar-chart-total">{formatCurrency(totalExpense)}</span>
        </div>
        <div class="bar-chart-plot" aria-label={t("month.chartExpenseAria")}>
          {#each expenseBars as bar, i (bar.key)}
            <div
              class="bar-col"
              style:--bar-index={i}
              role="button"
              tabindex="0"
              aria-pressed={activeBars.expense === `expense-${i}`}
              aria-label={`${bar.label}: ${t("common.husband")} ${formatCurrency(bar.husband)}, ${t("common.wife")} ${formatCurrency(bar.wife)}, ${t("common.total")} ${formatCurrency(bar.total)}`}
              onclick={() => toggleBar("expense", `expense-${i}`)}
              onkeydown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  toggleBar("expense", `expense-${i}`);
                }
              }}
            >
              <div class="bar-col-track">
                <div class="bar-stack" style:height={`${(bar.total / expenseMax) * 100}%`}>
                  <span class="bar-value">{isNarrow ? formatCompactIDR(bar.total) : formatCurrency(bar.total)}</span>
                  <div class="bar-fill">
                    <div class="bar-seg blue" style:height={`${bar.total ? (bar.husband / bar.total) * 100 : 0}%`} title={`${t("common.husband")}: ${formatCurrency(bar.husband)}`}>
                      {#if bar.husband > 0 && bar.wife > 0}
                        <span class="bar-seg-value">{formatInBarIDR(bar.husband)}</span>
                      {/if}
                    </div>
                    <div class="bar-seg rose" style:height={`${bar.total ? (bar.wife / bar.total) * 100 : 0}%`} title={`${t("common.wife")}: ${formatCurrency(bar.wife)}`}>
                      {#if bar.husband > 0 && bar.wife > 0}
                        <span class="bar-seg-value">{formatInBarIDR(bar.wife)}</span>
                      {/if}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          {/each}
        </div>
        <div class="bar-chart-labels">
          {#each expenseBars as bar, i (bar.key)}
            <span class="bar-label" class:combined={bar.key === "allTotal" || bar.key === "fixedSalary"} style:--bar-index={i}>{bar.label}</span>
          {/each}
        </div>
        <div class="bar-legend animate-stagger">
          <span class="legend-chip"><span class="legend-dot blue"></span>{t("common.husband")}</span>
          <span class="legend-chip"><span class="legend-dot rose"></span>{t("common.wife")}</span>
        </div>
      </div>
    </div>

    <div class="sr-only">
      <table>
        <caption>{t("month.chartDataTable")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("expense.nameLabel")}</th>
            <th scope="col">{t("common.husband")}</th>
            <th scope="col">{t("common.wife")}</th>
            <th scope="col">{t("common.total")}</th>
          </tr>
        </thead>
        <tbody>
          <tr><th scope="rowgroup" colspan="4">{t("month.chartIncomeTitle")}</th></tr>
          {#each incomeBars as bar (bar.key)}
            <tr>
              <th scope="row">{bar.label}</th>
              <td>{formatCurrency(bar.husband)}</td>
              <td>{formatCurrency(bar.wife)}</td>
              <td>{formatCurrency(bar.total)}</td>
            </tr>
          {/each}
          <tr><th scope="rowgroup" colspan="4">{t("month.chartExpenseTitle")}</th></tr>
          {#each expenseBars as bar (bar.key)}
            <tr>
              <th scope="row">{bar.label}</th>
              <td>{formatCurrency(bar.husband)}</td>
              <td>{formatCurrency(bar.wife)}</td>
              <td>{formatCurrency(bar.total)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <div class="chart-note">
      <span class="chart-note-icon">💡</span>
      <div class="chart-note-body">
        {#snippet conclusion(text: string)}
          {#each splitEmphasis(text) as run}
            {#if run.strong}<strong>{run.text}</strong>{:else}{run.text}{/if}
          {/each}
        {/snippet}
        <p>
          {@render conclusion(
            t("month.chartConclusionIncome", {
              income: formatCurrency(totalIncome),
              husband: formatCurrency(husbandIncome),
              wife: formatCurrency(wifeIncome)
            })
          )}
        </p>
        <p>
          {@render conclusion(
            t("month.chartConclusionSplit", {
              fixed: formatCurrency(totalFixedExpenses),
              salary: formatCurrency(dailyFromSalaryTotal),
              remaining: formatCurrency(Math.max(balanceAfterFixed - dailyFromSalaryTotal, 0))
            })
          )}
        </p>
        <p>
          {@render conclusion(
            t("month.chartConclusionSavings", {
              total: formatCurrency(totalExpense),
              savings: formatCurrency(dailyFromSavingsTotal)
            })
          )}
        </p>
      </div>
    </div>
  </div>
{/if}
</div>

<style>
  .chart-slot { display: grid; }
  .chart-slot > * { grid-area: 1 / 1; min-width: 0; }
  .chart-section { min-width: 0; background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-lg); padding: 1.25rem 1.5rem; box-shadow: var(--shadow-sm); }
  .chart-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 0.75rem; margin-bottom: 1.1rem; flex-wrap: wrap; }
  .chart-title { font-size: 0.9rem; font-weight: 800; color: var(--text-primary); }
  .chart-tabs, .chart-tabs-skel { display: none; }
  .chart-tabs {
    position: relative;
    flex-shrink: 0;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: center;
    padding: 3px;
    border-radius: var(--radius-pill);
    background: var(--bg-muted);
    border: 1px solid var(--surface-border);
  }
  .chart-tabs-skel { flex-shrink: 0; }
  .chart-tab-indicator {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc((100% - 6px) / 2);
    border-radius: var(--radius-pill);
    background: var(--surface);
    box-shadow: var(--shadow-sm);
    pointer-events: none;
    transition: transform var(--dur-base) var(--ease-spring);
  }
  .chart-tab-indicator.right { transform: translateX(100%); }
  .chart-tab {
    position: relative;
    z-index: var(--z-raised);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 26px;
    padding: 0;
    border-radius: var(--radius-pill);
    color: var(--text-tertiary);
    background: transparent;
    transition: color var(--dur-fast) var(--ease-out);
  }
  .chart-tab :global(.badge-icon) { width: 15px; height: 15px; }
  .chart-tab:hover { color: var(--text-secondary); }
  .chart-tab:focus-visible { outline: var(--focus-outline); outline-offset: 2px; }
  .chart-tab.active { color: var(--text-primary); }
  .charts-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.5rem; min-width: 0; }

  .bar-chart { display: flex; flex-direction: column; min-width: 0; --bar-start: 160ms; --bar-stagger: 80ms; }
  .bar-chart-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
  .bar-chart-title { font-size: 0.82rem; font-weight: 700; color: var(--text-secondary); }
  .bar-chart-total { font-size: 0.95rem; font-weight: 800; color: var(--text-primary); font-variant-numeric: tabular-nums; }

  .bar-chart-plot {
    position: relative;
    display: flex; align-items: flex-end; justify-content: space-around;
    gap: 0.75rem; height: 210px; min-width: 0; padding: 0.5rem 0.25rem 0;
  }
  .bar-chart-plot::after {
    content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 1px;
    background: var(--surface-border); transform-origin: left; transform: scaleX(1);
    animation: underlineGrow var(--dur-slow) var(--ease-out) backwards;
    animation-delay: 80ms;
  }
  .bar-col { display: flex; align-items: flex-end; justify-content: center; flex: 1; min-width: 0; height: 100%; max-width: 96px; }
  .bar-col:focus-visible { outline: 2px solid var(--accent-teal); outline-offset: 2px; border-radius: var(--radius-sm); }
  .bar-col-track { position: relative; width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center; }

  .bar-chart-labels {
    display: flex; justify-content: space-around;
    gap: 0.75rem; min-width: 0; padding: 0 0.25rem; margin-top: 0.55rem;
  }
  .bar-label {
    flex: 1; min-width: 0; max-width: 96px; overflow-wrap: anywhere;
    font-size: 0.74rem; font-weight: 600;
    color: var(--text-tertiary); text-align: center; line-height: 1.25;
    animation: barTextIn var(--dur-base) var(--ease-out) backwards;
    animation-delay: calc(var(--bar-index, 0) * var(--bar-stagger) + var(--bar-start) + 120ms);
  }
  .bar-label.combined { color: var(--text-primary); font-weight: 800; }
  .bar-label-skeleton {
    --bar-label-skeleton-line: 0.825rem;
    flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center;
  }
  .bar-label-line { width: 100%; }
  .bar-label-line.extra { display: none; }

  .bar-stack,
  .bar-stack-skel {
    width: 100%; max-width: 62px; min-height: 3px;
    display: flex; flex-direction: column;
    position: relative;
  }
  .bar-stack { transition: height var(--dur-slower) var(--ease-in-out); }

  @keyframes barRise {
    from { transform: scaleY(0); }
    to { transform: scaleY(1); }
  }
  .bar-fill {
    position: absolute; inset: 0;
    display: flex; flex-direction: column;
    border-radius: 8px 8px 0 0;
    overflow: hidden;
    transform-origin: bottom center;
    animation: barRise var(--dur-slower) var(--ease-out) backwards;
    animation-delay: calc(var(--bar-index, 0) * var(--bar-stagger) + var(--bar-start));
  }
  @media (prefers-reduced-motion: reduce) {
    .bar-fill { animation: none; transform: none; }
  }
  @keyframes barTextIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes chartPanelIn {
    from { opacity: 0; transform: translateY(6px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .bar-seg {
    width: 100%; position: relative;
    container-type: size; container-name: barseg;
    display: flex; align-items: center; justify-content: center;
    transition: height var(--dur-slower) var(--ease-in-out);
  }
  .bar-seg.blue { background: linear-gradient(180deg, var(--accent-blue), color-mix(in srgb, var(--accent-blue), var(--text-primary) 18%)); }
  .bar-seg.rose { background: linear-gradient(180deg, var(--accent-rose), color-mix(in srgb, var(--accent-rose), var(--text-primary) 18%)); }

  .bar-seg-value {
    font-size: 0.66rem; font-weight: 700; color: #fff;
    max-width: 100%; padding: 0 0.15rem;
    overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap; font-variant-numeric: tabular-nums;
    pointer-events: none; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
    animation: barTextIn var(--dur-base) var(--ease-out) backwards;
    animation-delay: calc(var(--bar-index, 0) * var(--bar-stagger) + var(--bar-start) + var(--dur-slower) + 60ms);
  }
  @container barseg (max-height: 1.2rem) {
    .bar-seg-value { display: none; }
  }

  .bar-value {
    position: absolute; bottom: calc(100% + 0.15rem); left: 50%; transform: translateX(-50%);
    font-size: 0.72rem; font-weight: 700; color: var(--text-secondary);
    white-space: nowrap; font-variant-numeric: tabular-nums;
    pointer-events: none;
    animation: barTextIn var(--dur-base) var(--ease-out) backwards;
    animation-delay: calc(var(--bar-index, 0) * var(--bar-stagger) + var(--bar-start) + var(--dur-slower));
  }

  .bar-legend { display: flex; gap: 1rem; margin-top: 0.85rem; justify-content: center; }
  .legend-chip { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.76rem; font-weight: 600; color: var(--text-secondary); }
  .legend-dot { width: 12px; height: 12px; border-radius: 4px; }
  .legend-dot.blue { background: var(--accent-blue); }
  .legend-dot.rose { background: var(--accent-rose); }

  .chart-note { display: flex; gap: 0.6rem; margin-top: 1.25rem; padding: 0.85rem 1rem; background: var(--bg-muted); border-radius: var(--radius-md); font-size: 0.82rem; color: var(--text-secondary); line-height: 1.6; }
  .chart-note-icon { font-size: 1.1rem; flex-shrink: 0; }
  .chart-note-body { display: flex; flex-direction: column; gap: 0.35rem; }
  .chart-note-body p { margin: 0; }
  .chart-note-lines { display: flex; flex-direction: column; }
  .chart-note-line.extra { display: none; }
  .chart-note-body strong { color: var(--text-primary); font-weight: 700; font-variant-numeric: tabular-nums; }

  @media (min-width: 769px) {
    .bar-label-skeleton { --bar-label-skeleton-line: 0.925rem; }
  }
  @media (max-width: 1000px) {
    .charts-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 768px) {
    .charts-grid { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
    .chart-section {
      padding: 0.95rem 0.9rem;
      --chart-note-skel-h: 1.125rem;
      --bar-val-skel-h: 0.8rem;
    }
    .chart-header { margin-bottom: 0.85rem; flex-wrap: nowrap; gap: 0.5rem; }
    .chart-title { min-width: 0; font-size: 0.86rem; line-height: 1.25; }
    .chart-tabs { display: inline-grid; }
    .chart-tabs-skel { display: block; }
    .bar-chart.mobile-hidden { display: none; }
    .bar-chart.tab-switched {
      --bar-start: 40ms;
      animation: chartPanelIn var(--dur-base) var(--ease-out) backwards;
    }
    .bar-chart-head { margin-bottom: 0.65rem; }
    .bar-chart-plot { height: 165px; gap: 0.25rem; padding: 0.95rem 0 0; }
    .bar-chart-labels { gap: 0.25rem; padding-left: 0; padding-right: 0; }
    .bar-label-line.extra, .chart-note-line.extra { display: block; }
    .bar-col { max-width: none; }
    .bar-label { max-width: none; font-size: 0.66rem; }
    .bar-value { font-size: 0.52rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    .bar-legend { margin-top: 0.65rem; }
    .chart-note { margin-top: 0.95rem; padding: 0.7rem 0.85rem; font-size: 0.76rem; line-height: 1.48; }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar-chart.tab-switched { animation: none; }
  }
</style>
