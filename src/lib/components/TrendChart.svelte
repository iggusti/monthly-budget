<script lang="ts">
  import { buildTrendSeries } from "#lib/trend";
  import { formatCurrency, type MonthBudget } from "#lib/types";
  import { monthLabel } from "#lib/period";
  import { lang, t } from "#lib/i18n.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  interface Props {
    budgets: readonly MonthBudget[];
    loading?: boolean;
  }

  let { budgets, loading = false }: Props = $props();

  const locale = $derived(lang.value === "id" ? "id-ID" : "en-US");
  const series = $derived(buildTrendSeries(budgets, 6));
  const maxTotal = $derived(
    Math.max(...series.map((point) => Math.max(point.totalIncome, point.totalExpense)), 1)
  );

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
</script>

{#if loading}
  <section class="trend-card" aria-hidden="true">
    <div class="trend-head">
      <div class="trend-head-copy">
        <Skeleton width="175px" height="1.35rem" />
        <Skeleton width="230px" height="1.14rem" style="margin-top:0.15rem;" />
      </div>
      <div class="trend-legend">
        {#each [64, 48, 56, 72] as w}
          <span class="legend-chip">
            <Skeleton width="9px" height="9px" radius="3px" />
            <Skeleton width="{w}px" height="1.05rem" />
          </span>
        {/each}
      </div>
    </div>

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
  </section>
{:else if series.length >= 2}
  <section class="trend-card" aria-label={t("dashboard.trendTitle")}>
    <div class="trend-head">
      <div>
        <h2 class="trend-title">{t("dashboard.trendTitle")}</h2>
        <p class="trend-sub">{t("dashboard.trendSub", { n: series.length })}</p>
      </div>
      <div class="trend-legend" aria-hidden="true">
        <span class="legend-chip"><span class="dot income"></span>{t("dashboard.trendIncome")}</span>
        <span class="legend-chip"><span class="dot fixed"></span>{t("dashboard.trendFixed")}</span>
        <span class="legend-chip"><span class="dot salary"></span>{t("dashboard.trendSalary")}</span>
        <span class="legend-chip"><span class="dot savings"></span>{t("dashboard.trendSavings")}</span>
      </div>
    </div>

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

  .trend-label {
    font-size: 0.72rem;
    font-weight: 700;
    color: var(--text-secondary);
  }

  @media (max-width: 640px) {
    .trend-card { padding: 1rem 0.9rem; }
    .trend-plot { gap: 0.2rem; padding-top: 1.15rem; }
    .trend-col { padding: 0.25rem 0.05rem; }
    .trend-bars { height: 98px; gap: 0.65rem; }
    .trend-bar-track { width: 14px; }
    .trend-bar-val { font-size: 0.52rem; }
    .currency-prefix { display: none; }
  }
</style>
