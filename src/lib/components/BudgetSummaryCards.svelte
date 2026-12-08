<script lang="ts">
  import { fly } from "svelte/transition";
  import { MOTION, motionFly } from "#lib/motion";
  import { formatCurrency } from "#lib/types";
  import { t } from "#lib/i18n.svelte";
  import CountUp from "#lib/components/CountUp.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  interface Props {
    loading?: boolean;
    totalIncome?: number;
    husbandIncome?: number;
    wifeIncome?: number;
    showEqualSplitTransfer?: boolean;
    equalSplitTransfer?: number;
    equalSplitAmount?: number;
    transferDirection?: string;
    totalExpense?: number;
    husbandTotalExpense?: number;
    wifeTotalExpense?: number;
    dailyFromSavingsTotal?: number;
    husbandDailyFromSavingsTotal?: number;
    wifeDailyFromSavingsTotal?: number;
  }

  let {
    loading = false,
    totalIncome = 0,
    husbandIncome = 0,
    wifeIncome = 0,
    showEqualSplitTransfer = false,
    equalSplitTransfer = 0,
    equalSplitAmount = 0,
    transferDirection = "",
    totalExpense = 0,
    husbandTotalExpense = 0,
    wifeTotalExpense = 0,
    dailyFromSavingsTotal = 0,
    husbandDailyFromSavingsTotal = 0,
    wifeDailyFromSavingsTotal = 0
  }: Props = $props();

  const equalSplitTransferAmount = $derived(Math.abs(equalSplitTransfer));
</script>

{#if loading}
  <div class="summary-row" aria-hidden="true">
    {#each ["income", "split", "expense", "savings"] as tone}
      <div class="stat-card {tone}">
        <Skeleton width="65%" height="1.08rem" style="margin-bottom:0.5rem;" />
        <Skeleton width="85%" height="2.25rem" style="margin-bottom:0.4rem;" />
        <div class="stat-sub-skel">
          <Skeleton width="100%" height="1.17rem" />
          <Skeleton width="55%" height="1.17rem" />
        </div>
      </div>
    {/each}
  </div>
{:else}
  <div class="summary-row animate-stagger" in:fly={motionFly(10, MOTION.slow, 60)}>
    <div class="stat-card income">
      <span class="stat-label">{t("month.totalIncome")}</span>
      <CountUp value={totalIncome} class="stat-value" />
      <span class="stat-sub">
        {t("common.husband")} {formatCurrency(husbandIncome)} · {t("common.wife")} {formatCurrency(wifeIncome)}
      </span>
    </div>
    <div class="stat-card split" class:negative={showEqualSplitTransfer && equalSplitTransfer < 0}>
      {#if showEqualSplitTransfer}
        <span class="stat-label">{t("month.equalSplitTransfer")}</span>
        <CountUp value={equalSplitTransferAmount} class="stat-value" />
        <span class="stat-sub">
          {transferDirection}
          · {t("month.eachHolds", { amount: formatCurrency(equalSplitAmount) })}
        </span>
      {:else}
        <span class="stat-label">{t("dashboard.maxPlannedPerPerson")}</span>
        <CountUp value={equalSplitAmount} class="stat-value" />
        <span class="stat-sub">
          {#if equalSplitTransferAmount > 0}
            {t("month.splitTransferNote")}
            <strong class="split-amount">{formatCurrency(equalSplitTransferAmount)}</strong>
            · {transferDirection}
          {:else}
            {t("month.splitTransferNone")}
          {/if}
        </span>
      {/if}
    </div>
    <div class="stat-card expense">
      <span class="stat-label">{t("month.totalExpense")}</span>
      <CountUp value={totalExpense} class="stat-value" />
      <span class="stat-sub">
        {t("common.husband")} {formatCurrency(husbandTotalExpense)} · {t("common.wife")} {formatCurrency(wifeTotalExpense)}
      </span>
    </div>
    <div class="stat-card savings">
      <span class="stat-label">{t("month.totalDailyFromSavings")}</span>
      <CountUp value={dailyFromSavingsTotal} class="stat-value" />
      <span class="stat-sub">
        {t("common.husband")} {formatCurrency(husbandDailyFromSavingsTotal)} · {t("common.wife")} {formatCurrency(wifeDailyFromSavingsTotal)}
      </span>
    </div>
  </div>
{/if}

<style>
  .summary-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; min-width: 0; }
  .stat-card { min-width: 0; background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-lg); padding: 1.25rem 1.5rem; box-shadow: var(--shadow-sm); transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out); }
  .stat-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
  .stat-label { font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-tertiary); display: block; margin-bottom: 0.5rem; }
  .stat-sub { font-size: 0.78rem; color: var(--text-tertiary); display: block; line-height: 1.5; overflow-wrap: anywhere; }
  .stat-sub-skel { display: flex; flex-direction: column; }
  .stat-sub .split-amount {
    font-size: 0.86rem; font-weight: 800; letter-spacing: -0.01em;
    color: var(--text-primary); white-space: nowrap;
  }
  .stat-card :global(.stat-value) { font-size: 1.5rem; font-weight: 800; letter-spacing: -0.03em; display: block; margin-bottom: 0.4rem; }
  .stat-card.income :global(.stat-value) { color: var(--success); }
  .stat-card.expense :global(.stat-value) { color: var(--accent-gold-ink); }
  .stat-card.savings :global(.stat-value) { color: var(--accent-blue); }
  .stat-card.split { background: linear-gradient(135deg, var(--accent-teal-light), var(--surface)); border-color: color-mix(in srgb, var(--accent-teal) 35%, transparent); }
  .stat-card.split :global(.stat-value) { color: var(--accent-teal); }
  .stat-card.split.negative :global(.stat-value) { color: var(--danger); }

  @media (max-width: 1000px) {
    .summary-row { grid-template-columns: repeat(2, 1fr); }
  }
  @media (max-width: 768px) {
    .summary-row { grid-template-columns: 1fr; }
  }
</style>
