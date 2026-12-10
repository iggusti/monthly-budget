<script lang="ts">
  import { formatCurrency, formatPeriod, totalExpenses, type MonthBudget, type MonthTotals } from "#lib/types";
  import { highlightSegments } from "#lib/search";
  import { monthLabel } from "#lib/period";
  import { lang, t } from "#lib/i18n.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  export interface MonthMatch {
    id: string;
    name: string;
    section: string;
  }

  interface Props {
    loading?: boolean;
    id?: string;
    budget?: MonthBudget;
    totals?: MonthTotals | null;
    exists?: boolean;
    isCurrent?: boolean;
    isPast?: boolean;
    isUpcoming?: boolean;
    searchActive?: boolean;
    searchQuery?: string;
    matches?: MonthMatch[];
    onCreateMonth?: (id: string) => void;
  }

  let {
    loading = false,
    id = "",
    budget,
    totals = null,
    exists = false,
    isCurrent = false,
    isPast = false,
    isUpcoming = false,
    searchActive = false,
    searchQuery = "",
    matches = [],
    onCreateMonth = () => {}
  }: Props = $props();

  const locale = $derived(lang.value === "id" ? "id-ID" : "en-US");
  const periodText = $derived(
    formatPeriod(budget?.periodStart, budget?.periodEnd, locale) || budget?.period || "25th → 24th"
  );
</script>

{#if loading}
  <div class="month-card" aria-hidden="true">
    <div class="card-link">
      <div class="card-top">
        <div class="card-titleblock">
          <Skeleton width="110px" height="1.26rem" />
          <Skeleton width="92px" height="1.1rem" />
        </div>
        <Skeleton width="54px" height="1.4rem" radius="var(--radius-pill)" />
      </div>
      <div class="card-expenses">
        <div class="card-person">
          <Skeleton width="56px" height="1.08rem" />
          <Skeleton width="84px" height="1.35rem" />
        </div>
        <div class="card-groups">
          {#each Array(2) as _}
            <div class="card-group">
              <Skeleton width="50px" height="1.02rem" style="margin-bottom:0.3rem;" />
              <div class="card-group-row"><Skeleton width="44px" height="1.14rem" /><Skeleton width="72px" height="1.14rem" /></div>
              <div class="card-group-row"><Skeleton width="52px" height="1.14rem" /><Skeleton width="72px" height="1.14rem" /></div>
              <div class="card-group-row"><Skeleton width="48px" height="1.14rem" /><Skeleton width="72px" height="1.14rem" /></div>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </div>
{:else}
  <div
    class="month-card"
    id="month-{id}"
    class:current={isCurrent}
    class:exists={exists}
    class:past={exists && isPast}
  >
    <a
      href="/month/{id}"
      class="card-link"
      onclick={(e) => {
        if (!exists) {
          e.preventDefault();
          onCreateMonth(id);
        }
      }}
    >
      <div class="card-top">
        <div class="card-titleblock">
          <span class="card-month">{monthLabel(id, locale)}</span>
          <span class="card-period">{periodText}</span>
        </div>
        {#if searchActive}
          <span class="card-badge match">{matches.length}</span>
        {:else if isCurrent && exists}
          <span class="card-badge current">{t("dashboard.active")}</span>
        {:else if isUpcoming}
          <span class="card-badge upcoming">{t("dashboard.upcoming")}</span>
        {:else if isPast && exists}
          <span class="card-badge past">{t("dashboard.past")}</span>
        {:else}
          <span class="card-badge new">{t("dashboard.new")}</span>
        {/if}
      </div>

      {#if searchActive}
        <ul class="card-matches">
          {#each matches as match (match.id + match.section)}
            <li class="card-match">
              <span class="card-match-section">{match.section}</span>
              <span class="card-match-name">
                {#each highlightSegments(match.name, searchQuery) as segment}{#if segment.match}<mark>{segment.text}</mark>{:else}{segment.text}{/if}{/each}
              </span>
            </li>
          {/each}
        </ul>
      {:else if exists && totals}
        <div class="card-expenses">
          <div class="card-person">
            <span class="card-person-label">{t("dashboard.expense")}</span>
            <span class="card-person-value">{formatCurrency(totalExpenses(totals))}</span>
          </div>
          <div class="card-groups">
            <div class="card-group">
              <span class="card-group-title">{t("common.husband")}</span>
              <div class="card-group-row"><span>{t("common.fixed")}</span><b class="blue">{formatCurrency(totals.husbandFixedTotal)}</b></div>
              <div class="card-group-row"><span>{t("common.salary")}</span><b class="blue">{formatCurrency(totals.husbandDailyFromSalaryTotal)}</b></div>
              <div class="card-group-row"><span>{t("common.savings")}</span><b class="blue">{formatCurrency(totals.husbandDailyFromSavingsTotal)}</b></div>
            </div>
            <div class="card-group">
              <span class="card-group-title">{t("common.wife")}</span>
              <div class="card-group-row"><span>{t("common.fixed")}</span><b class="rose">{formatCurrency(totals.wifeFixedTotal)}</b></div>
              <div class="card-group-row"><span>{t("common.salary")}</span><b class="rose">{formatCurrency(totals.wifeDailyFromSalaryTotal)}</b></div>
              <div class="card-group-row"><span>{t("common.savings")}</span><b class="rose">{formatCurrency(totals.wifeDailyFromSavingsTotal)}</b></div>
            </div>
          </div>
        </div>
      {:else}
        <div class="card-empty">
          <span class="card-empty-icon">+</span>
          <span>{t("dashboard.noBudgetYetTap")}</span>
        </div>
      {/if}
    </a>
  </div>
{/if}

<style>
  .month-card {
    position: relative; background: var(--surface); border: 1px solid var(--surface-border);
    border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--shadow-sm);
    display: flex; flex-direction: column;
    transition: transform var(--dur-base) var(--ease-out), box-shadow var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out);
  }
  .month-card::before { content: ""; position: absolute; inset: 0 0 auto 0; height: 3px; background: var(--surface-border); transition: height var(--dur-base) var(--ease-out); }
  .month-card.exists:hover,
  .month-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-lg); }
  .month-card:active { transform: translateY(-1px) scale(0.995); }
  .month-card:hover::before { height: 4px; }

  .month-card::after {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.22) 50%, transparent 70%);
    transform: translateX(-120%); transition: transform var(--dur-slower) var(--ease-out);
  }
  .month-card.exists:hover::after { transform: translateX(120%); }
  :global(:root[data-theme="dark"]) .month-card.exists:hover::after {
    background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.06) 50%, transparent 70%);
  }

  .card-link { text-decoration: none; color: inherit; padding: 1.15rem 1.25rem; display: flex; flex-direction: column; gap: 0.85rem; flex: 1; }
  @media (max-width: 768px) {
    .card-link { gap: 0.6rem; }
  }

  .card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; min-height: 4.5rem; }
  @media (max-width: 768px) {
    .card-top { min-height: auto; }
  }
  .card-titleblock { display: flex; flex-direction: column; gap: 0.1rem; min-width: 0; }
  .card-month { font-size: 1.05rem; font-weight: 800; color: var(--text-primary); line-height: 1.2; }
  .card-period { font-size: 0.74rem; color: var(--text-tertiary); }

  .card-badge {
    flex-shrink: 0; font-size: var(--fs-caption); font-weight: 800;
    text-transform: uppercase; letter-spacing: var(--tracking-caption);
    padding: 0.22rem 0.6rem; border-radius: var(--radius-pill);
  }
  .card-badge.new { background: var(--accent-gold-light); color: var(--accent-gold-ink); }
  .card-badge.past { background: var(--bg-muted); color: var(--text-tertiary); }
  .card-badge.upcoming { background: var(--accent-teal-light); color: var(--accent-teal); }
  .card-badge.current { background: var(--success-light); color: var(--success); }
  .card-badge.match { background: var(--accent-gold-light); color: var(--accent-gold-ink); }

  .card-matches { display: flex; flex-direction: column; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
  .card-match { display: flex; flex-direction: column; gap: 0.1rem; background: var(--bg-muted); border-radius: var(--radius-sm); padding: 0.4rem 0.6rem; }
  .card-match-section { font-size: var(--fs-caption); font-weight: 800; text-transform: uppercase; letter-spacing: var(--tracking-caption); color: var(--text-tertiary); }
  .card-match-name { font-size: 0.85rem; font-weight: 600; color: var(--text-primary); overflow-wrap: anywhere; }
  .card-match-name mark {
    background: var(--accent-gold);
    color: var(--on-accent);
    padding: 0 0.15rem;
    border-radius: 2px;
    font-weight: 600;
  }

  .card-expenses { display: flex; flex-direction: column; gap: 0.85rem; min-width: 0; }
  @media (max-width: 768px) {
    .card-expenses { gap: 0.6rem; }
  }
  @media (min-width: 769px) {
    .card-expenses { margin-top: auto; }
  }

  .card-person { display: flex; align-items: baseline; justify-content: space-between; background: linear-gradient(135deg, var(--accent-teal-light), var(--surface)); border-radius: var(--radius-md); padding: 0.45rem 0.7rem; }
  .card-person-label { font-size: 0.72rem; font-weight: 700; color: var(--text-secondary); }
  .card-person-value { font-size: 0.9rem; font-weight: 800; color: var(--accent-teal); }

  .card-groups { display: flex; flex-direction: column; gap: 0.5rem; }
  .card-group { min-width: 0; background: var(--bg-muted); border-radius: var(--radius-sm); padding: 0.5rem 0.7rem; }
  .card-group-title { display: block; font-size: 0.68rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-secondary); margin-bottom: 0.3rem; }
  .card-group-row { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; min-width: 0; font-size: 0.76rem; color: var(--text-tertiary); padding: 0.12rem 0; }
  .card-group-row b { min-width: 0; overflow-wrap: anywhere; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .card-group-row b.rose { color: var(--accent-rose); }
  .card-group-row b.blue { color: var(--accent-blue); }

  .card-empty {
    display: flex; align-items: center; gap: 0.5rem; justify-content: center;
    padding: 1.25rem; border: 1.5px dashed var(--surface-border); border-radius: var(--radius-md);
    color: var(--text-tertiary); font-size: 0.85rem; font-weight: 600;
    margin-top: auto;
  }
  .card-empty-icon { font-size: 1.1rem; font-weight: 700; color: var(--accent-gold-ink); }

  .month-card.current { border-color: color-mix(in srgb, var(--accent-teal) 55%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--accent-teal) 20%, transparent), var(--shadow-md); }
  .month-card.current::before { background: linear-gradient(90deg, var(--accent-teal), var(--accent-gold)); background-size: 200% 100%; animation: gradientPan 6s var(--ease-in-out) infinite; }
  .month-card.past::before { background: var(--bg-muted); }
</style>
