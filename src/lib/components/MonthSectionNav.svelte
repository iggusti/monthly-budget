<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import { MOTION, motionFade, motionFly } from "#lib/motion";
  import { t } from "#lib/i18n.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";

  interface SectionLink {
    key: string;
    title: string;
  }

  interface Props {
    showSectionNav: boolean;
    navLoading: boolean;
    isActiveMonth: boolean;
    navMonthLabel: string;
    periodLabel?: string;
    canGoPrevious: boolean;
    canGoNext: boolean;
    sections: SectionLink[];
    onToggleMenu: () => void;
    onCloseMenu: () => void;
    onGoToSection: (index: number) => void;
    onGoPrev: () => void;
    onGoNext: () => void;
  }

  let {
    showSectionNav,
    navLoading,
    isActiveMonth,
    navMonthLabel,
    periodLabel = "",
    canGoPrevious,
    canGoNext,
    sections,
    onToggleMenu,
    onCloseMenu,
    onGoToSection,
    onGoPrev,
    onGoNext
  }: Props = $props();

  /** Keep the fixed nav outside the page transition's transformed wrapper. */
  function portalToBody(node: HTMLElement) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      }
    };
  }
</script>

<div class="section-nav" use:portalToBody>
  {#if showSectionNav}
    <button
      class="section-nav-backdrop"
      type="button"
      tabindex="-1"
      aria-label={t("month.sectionMenuClose")}
      onclick={onCloseMenu}
      transition:fade={motionFade(MOTION.fast)}
    ></button>
    <nav
      id="section-nav-menu"
      class="section-nav-menu"
      aria-label={t("month.sectionMenu")}
      transition:fly={motionFly(8, MOTION.fast)}
    >
      <div class="section-nav-month" role="group" aria-label={t("month.navAria")}>
        <button
          class="section-nav-month-btn"
          type="button"
          aria-label={t("month.prevMonth")}
          disabled={!canGoPrevious}
          onclick={onGoPrev}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span class="section-nav-month-label">
          {#if isActiveMonth}<span class="section-nav-month-dot" aria-hidden="true"></span>{/if}
          <span class="section-nav-month-name">{navMonthLabel}</span>
        </span>
        <button
          class="section-nav-month-btn"
          type="button"
          aria-label={t("month.nextMonth")}
          disabled={!canGoNext}
          onclick={onGoNext}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>

      <span class="section-nav-title">{t("month.sectionMenu")}</span>
      {#each sections as section, i (section.key)}
        <button class="section-nav-item" type="button" style="--stagger: {i}" onclick={() => onGoToSection(i + 1)}>
          <span>{section.title}</span>
          <svg
            viewBox="0 0 24 24"
            class="section-nav-chevron"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      {/each}
    </nav>
  {/if}

  <button
    class="section-nav-fab"
    type="button"
    aria-expanded={showSectionNav}
    aria-controls="section-nav-menu"
    aria-label={showSectionNav ? t("month.sectionMenuClose") : t("month.sectionMenu")}
    onclick={onToggleMenu}
  >
    {#if showSectionNav}
      <svg
        viewBox="0 0 24 24"
        class="section-nav-icon"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    {:else}
      <svg
        viewBox="0 0 24 24"
        class="section-nav-icon"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="4.5" cy="6" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="4.5" cy="18" r="1.1" fill="currentColor" stroke="none" />
        <path d="M9 6h11M9 12h11M9 18h11" />
      </svg>
    {/if}
  </button>
</div>

{#if navLoading}
  <nav class="month-nav" aria-hidden="true">
    <Skeleton width="var(--month-nav-btn-size)" height="var(--month-nav-btn-size)" radius="50%" />
    <div class="month-nav-label">
      <Skeleton width="120px" height="var(--month-nav-label-line1)" />
      <Skeleton width="96px" height="var(--month-nav-label-line2)" />
    </div>
    <Skeleton width="var(--month-nav-btn-size)" height="var(--month-nav-btn-size)" radius="50%" />
  </nav>
{:else}
  <nav class="month-nav" aria-label={t("month.navAria")}>
    <button
      class="month-nav-btn"
      type="button"
      aria-label={t("month.prevMonth")}
      disabled={!canGoPrevious}
      onclick={onGoPrev}
    >
      <svg class="month-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>
    <div class="month-nav-label">
      <span class="month-nav-month">
        {#if isActiveMonth}<span class="month-nav-dot" aria-hidden="true"></span>{/if}
        <span class="month-nav-name">{navMonthLabel}</span>
      </span>
      {#if periodLabel}
        <span class="month-nav-range">{periodLabel}</span>
      {/if}
    </div>
    <button
      class="month-nav-btn"
      type="button"
      aria-label={t("month.nextMonth")}
      disabled={!canGoNext}
      onclick={onGoNext}
    >
      <svg class="month-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 18l6-6-6-6" />
      </svg>
    </button>
  </nav>
{/if}

<style>
  .section-nav {
    display: none;
    position: fixed;
    inset: auto 0 0;
    height: calc(3.4rem + 1rem + env(safe-area-inset-bottom, 0px));
    z-index: var(--z-overlay);
    pointer-events: none;
  }

  .section-nav-backdrop {
    position: fixed;
    inset: 0;
    z-index: var(--z-behind);
    background: var(--scrim-soft);
    backdrop-filter: blur(2px);
    border: none;
    padding: 0;
    cursor: default;
    touch-action: none;
    pointer-events: auto;
  }

  .section-nav-menu {
    position: absolute;
    right: calc(1rem + env(safe-area-inset-right, 0px));
    bottom: calc(3.4rem + 1.75rem + env(safe-area-inset-bottom, 0px));
    z-index: var(--z-raised);
    width: min(19rem, calc(100% - 2rem - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)));
    pointer-events: auto;
    max-height: min(68vh, 32rem);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    background: var(--surface);
    border: 1px solid var(--surface-border);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
    transform-origin: bottom right;
  }

  .section-nav-month {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin-bottom: 0.3rem;
    padding: 0.3rem;
    background: var(--bg-muted);
    border-radius: var(--radius-md);
  }
  .section-nav-month-btn {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 2.15rem;
    height: 2.15rem;
    border-radius: var(--radius-circle);
    border: 1px solid transparent;
    background: var(--surface);
    color: var(--text-primary);
    box-shadow: var(--shadow-sm);
    transition: color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out), transform var(--dur-base) var(--ease-spring);
  }
  .section-nav-month-btn svg { display: block; width: 1.05rem; height: 1.05rem; }
  .section-nav-month-btn:hover:not(:disabled) { color: var(--accent-gold-ink); border-color: var(--accent-gold); transform: scale(1.06); }
  .section-nav-month-btn:active:not(:disabled) { transform: scale(0.94); }
  .section-nav-month-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .section-nav-month-label {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    flex: 1;
    min-width: 0;
    font-family: var(--font-serif);
    font-size: 0.95rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--text-primary);
  }
  .section-nav-month-name { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .section-nav-month-dot {
    flex-shrink: 0;
    width: 0.38rem;
    height: 0.38rem;
    border-radius: var(--radius-circle);
    background: var(--success);
    box-shadow: 0 0 0 2px var(--success-light);
  }

  .section-nav-title {
    padding: 0.35rem 0.65rem 0.45rem;
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-tertiary);
  }

  .section-nav-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
    width: 100%;
    padding: 0.6rem 0.65rem;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 500;
    line-height: 1.35;
    text-align: left;
    animation: riseIn var(--dur-base) var(--ease-out) backwards;
    animation-delay: calc(var(--stagger, 0) * 0.03s);
    transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), padding-left var(--dur-base) var(--ease-out);
  }
  .section-nav-item:hover,
  .section-nav-item:active {
    background: var(--accent-gold-light);
    color: var(--text-primary);
    padding-left: 0.85rem;
  }
  .section-nav-chevron {
    flex-shrink: 0;
    width: 1rem;
    height: 1rem;
    color: var(--text-tertiary);
    transition: transform var(--dur-base) var(--ease-out), color var(--dur-fast) var(--ease-out);
  }
  .section-nav-item:hover .section-nav-chevron { color: var(--accent-gold-ink); transform: translateX(3px); }

  .section-nav-fab {
    position: absolute;
    right: calc(1rem + env(safe-area-inset-right, 0px));
    bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
    z-index: var(--z-raised);
    pointer-events: auto;
    display: grid;
    place-items: center;
    width: 3.4rem;
    height: 3.4rem;
    border-radius: var(--radius-circle);
    color: var(--on-accent);
    background: linear-gradient(135deg, var(--accent-gold), var(--accent-rose));
    box-shadow: var(--shadow-fab);
    transition: transform var(--dur-base) var(--ease-spring), box-shadow var(--dur-base) var(--ease-out);
  }
  .section-nav-fab:hover {
    transform: translateY(-2px) scale(1.03);
    box-shadow: var(--shadow-fab-hover);
  }
  .section-nav-fab:active { transform: scale(0.96); }
  .section-nav-fab:focus-visible { outline: var(--focus-outline); outline-offset: 3px; }
  .section-nav-icon { width: 1.35rem; height: 1.35rem; transition: transform var(--dur-base) var(--ease-spring); }
  .section-nav-fab:hover .section-nav-icon { transform: rotate(90deg); }

  .month-nav {
    --month-nav-btn-size: 2.3rem;
    --month-nav-label-line1: 1.1rem;
    --month-nav-label-line2: 1rem;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    margin: 2rem 0 0;
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--surface-border);
  }
  .month-nav-btn {
    display: grid;
    place-items: center;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: var(--radius-circle);
    border: 1px solid var(--surface-border);
    background: var(--bg);
    color: var(--text-primary);
    cursor: pointer;
    transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out), transform var(--dur-base) var(--ease-spring);
  }
  .month-nav-icon { width: 1.15rem; height: 1.15rem; display: block; }
  .month-nav-btn:hover:not(:disabled) {
    background: var(--bg-muted);
    color: var(--accent-gold-ink);
    border-color: var(--accent-gold);
    transform: scale(1.08);
  }
  .month-nav-btn:active:not(:disabled) { transform: scale(0.94); }
  .month-nav-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
    color: var(--text-tertiary);
  }
  .month-nav-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    min-width: 0;
    max-width: 15rem;
    padding: 0 0.5rem;
  }
  .month-nav-month {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    max-width: 100%;
    font-family: var(--font-serif);
    font-size: 1.02rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.01em;
    color: var(--text-primary);
  }
  .month-nav-name {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .month-nav-dot {
    flex-shrink: 0;
    width: 0.42rem;
    height: 0.42rem;
    border-radius: var(--radius-circle);
    background: var(--success);
    box-shadow: 0 0 0 2px var(--success-light);
  }
  .month-nav-range {
    max-width: 100%;
    overflow: hidden;
    font-size: 0.68rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: var(--text-tertiary);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  @media (min-width: 769px) {
    .month-nav {
      --month-nav-btn-size: 2.6rem;
      --month-nav-label-line1: 1.225rem;
      --month-nav-label-line2: 1.09rem;
    }
  }

  @media (max-width: 768px) {
    .section-nav { display: block; }
    .month-nav { gap: 0.4rem; }
    .month-nav-btn { width: 2.3rem; height: 2.3rem; }
    .month-nav-label { max-width: 11rem; padding: 0 0.35rem; }
    .month-nav-month { font-size: 0.92rem; }
    .month-nav-range { font-size: 0.62rem; }
  }
</style>
