<script lang="ts">
  import { fade } from "svelte/transition";
  import { MOTION, motionFade } from "#lib/motion";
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

<div class="summary-slot">
{#if loading}
  <div class="summary-row" aria-hidden="true" out:fade={motionFade(MOTION.fast)}>
    {#each [{ tone: "income", wrapLabel: false }, { tone: "split", wrapLabel: true }, { tone: "expense", wrapLabel: false }, { tone: "savings", wrapLabel: true }] as card}
      <div class="stat-card {card.tone}">
        <div class="stat-label-skel">
          <Skeleton width="76%" height="var(--stat-label-skel-h, 1.08rem)" />
          {#if card.wrapLabel}
            <div class="stat-label-line extra">
              <Skeleton width="48%" height="var(--stat-label-skel-h, 1.08rem)" />
            </div>
          {/if}
        </div>
        <div class="stat-value-skel">
          <Skeleton width="85%" height="var(--stat-value-skel-h, 2.25rem)" />
        </div>
        <div class="stat-sub-skel">
          <Skeleton width="100%" height="var(--stat-sub-skel-h, 1.17rem)" />
          <Skeleton width="62%" height="var(--stat-sub-skel-h, 1.17rem)" />
        </div>
      </div>
    {/each}
  </div>
{:else}
  <div class="summary-row animate-stagger" in:fade={motionFade(MOTION.base, 40)}>
    <div class="stat-card income">
      <span class="stat-label">{t("month.totalIncome")}</span>
      <CountUp value={totalIncome} class="stat-value" />
      <span class="stat-sub stat-sub-pair">
        <span class="stat-sub-part">{t("common.husband")} {formatCurrency(husbandIncome)}</span>
        <span class="stat-sub-sep" aria-hidden="true"> · </span>
        <span class="stat-sub-part">{t("common.wife")} {formatCurrency(wifeIncome)}</span>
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
      <span class="stat-sub stat-sub-pair">
        <span class="stat-sub-part">{t("common.husband")} {formatCurrency(husbandTotalExpense)}</span>
        <span class="stat-sub-sep" aria-hidden="true"> · </span>
        <span class="stat-sub-part">{t("common.wife")} {formatCurrency(wifeTotalExpense)}</span>
      </span>
    </div>
    <div class="stat-card savings">
      <span class="stat-label">{t("month.totalDailyFromSavings")}</span>
      <CountUp value={dailyFromSavingsTotal} class="stat-value" />
      <span class="stat-sub stat-sub-pair">
        <span class="stat-sub-part">{t("common.husband")} {formatCurrency(husbandDailyFromSavingsTotal)}</span>
        <span class="stat-sub-sep" aria-hidden="true"> · </span>
        <span class="stat-sub-part">{t("common.wife")} {formatCurrency(wifeDailyFromSavingsTotal)}</span>
      </span>
    </div>
  </div>
{/if}
</div>

<style>
  .summary-slot { display: grid; }
  .summary-slot > * { grid-area: 1 / 1; min-width: 0; }
  .summary-row { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; min-width: 0; }
  .stat-card { display: flex; flex-direction: column; min-width: 0; background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-lg); padding: 1.25rem 1.5rem; box-shadow: var(--shadow-sm); transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out); }
  @supports (grid-template-rows: subgrid) {
    .stat-card {
      display: grid;
      grid-row: span 3;
      grid-template-rows: subgrid;
      row-gap: 0;
      align-content: start;
    }
  }
  @media (hover: hover) {
    .stat-card:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); }
  }
  .stat-label { font-size: 0.72rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-tertiary); display: block; margin-bottom: 0.5rem; }
  .stat-sub { font-size: 0.78rem; color: var(--text-tertiary); display: block; line-height: 1.5; overflow-wrap: anywhere; }
  .stat-label-skel { margin-bottom: 0.5rem; }
  .stat-label-line.extra { display: none; }
  .stat-value-skel { margin-bottom: 0.4rem; }
  .stat-sub-skel { display: flex; flex-direction: column; }
  .stat-sub .split-amount {
    font-size: 0.86rem; font-weight: 800; letter-spacing: -0.01em;
    color: var(--text-primary); white-space: nowrap;
  }
  .stat-card :global(.stat-value) { font-size: 1.5rem; font-weight: 800; letter-spacing: -0.03em; display: block; margin-bottom: 0.4rem; font-variant-numeric: tabular-nums; }
  .stat-card.income :global(.stat-value) { color: var(--success); }
  .stat-card.expense :global(.stat-value) { color: var(--accent-gold-ink); }
  .stat-card.savings :global(.stat-value) { color: var(--accent-blue); }
  .stat-card.split { background: linear-gradient(135deg, var(--accent-teal-light), var(--surface)); border-color: color-mix(in srgb, var(--accent-teal) 35%, transparent); }
  .stat-card.split :global(.stat-value) { color: var(--accent-teal); }
  .stat-card.split.negative :global(.stat-value) { color: var(--danger); }

  @media (max-width: 1000px) {
    .summary-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-width: 768px) {
    .summary-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.6rem;
      --stat-label-skel-h: 0.845rem;
      --stat-value-skel-h: 1.32rem;
      --stat-sub-skel-h: 0.95rem;
    }
    .stat-card { padding: 0.85rem 0.9rem; border-radius: var(--radius-md); }
    .stat-label { font-size: 0.65rem; line-height: 1.3; letter-spacing: 0.04em; margin-bottom: 0.3rem; }
    .stat-label-line.extra { display: block; }
    .stat-card :global(.stat-value) { font-size: clamp(0.95rem, 4.3vw, 1.18rem); line-height: 1.2; margin-bottom: 0.3rem; }
    .stat-sub { font-size: 0.69rem; line-height: 1.38; }
    .stat-sub-pair { display: flex; flex-direction: column; gap: 0.06rem; }
    .stat-sub-sep { display: none; }
    .stat-sub-part { font-variant-numeric: tabular-nums; }
    .stat-sub .split-amount { font-size: 0.76rem; }
    .stat-label-skel { margin-bottom: 0.3rem; }
    .stat-value-skel { margin-bottom: 0.3rem; }
    .stat-sub-skel { gap: 0.06rem; }
  }
  @supports not (grid-template-rows: subgrid) {
    @media (max-width: 768px) {
      .stat-label,
      .stat-label-skel { min-height: 2.6em; }
    }
  }
</style>
