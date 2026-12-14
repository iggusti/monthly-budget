<script lang="ts">
  import { fade } from "svelte/transition";
  import { MOTION, motionFade } from "#lib/motion";
  import { buildBackupJson, toBudgetsCsv, type RestoreSummary } from "#lib/backup";
  import { installPrompt } from "#lib/install-prompt.svelte";
  import { t } from "#lib/i18n.svelte";
  import BackupIcon from "#lib/components/BackupIcon.svelte";
  import Skeleton from "#lib/components/Skeleton.svelte";
  import type { MonthBudget } from "#lib/types";

  export interface RestorePreviewState {
    budgets: MonthBudget[];
    skipped: number;
    summary: RestoreSummary;
  }

  interface Props {
    loading?: boolean;
    budgets: readonly MonthBudget[];
    exportingPdf: boolean;
    restorePreview: RestorePreviewState | null;
    onDownload: (text: string, extension: string, mimeType: string) => void;
    onExportPdf: () => void;
    onSelectImportFile: (event: Event) => void;
    onCancelRestore: () => void;
    onConfirmRestore: () => void;
  }

  let {
    loading = false,
    budgets,
    exportingPdf,
    restorePreview,
    onDownload,
    onExportPdf,
    onSelectImportFile,
    onCancelRestore,
    onConfirmRestore
  }: Props = $props();

  let importInput = $state<HTMLInputElement | null>(null);
</script>

{#if loading}
  <section class="backup-panel" aria-hidden="true">
    <div class="backup-copy">
      <Skeleton width="150px" height="1.35rem" />
      <div class="backup-copy-lines">
        <Skeleton width="280px" height="1.15rem" />
        <div class="backup-copy-extra"><Skeleton width="240px" height="1.15rem" /></div>
      </div>
      <Skeleton width="220px" height="1.08rem" style="margin-top:0.15rem;" />
    </div>
    <div class="backup-actions skeleton-actions">
      {#each [138, 130, 128, 146] as width, idx}
        <div class="backup-skel-btn" class:primary-span={idx === 3} style:--btn-w="{width}px">
          <Skeleton width="100%" height="100%" radius="var(--radius-sm)" />
        </div>
      {/each}
    </div>
  </section>
{:else}
  <section class="backup-panel" in:fade={motionFade(MOTION.slow, 220)}>
    <div class="backup-copy">
      <h2>{t("backup.title")}</h2>
      <p>{t("backup.text")}</p>
      <small>{t("backup.importHint")}</small>
    </div>
    <div class="backup-actions">
      <button
        class="backup-btn"
        onclick={() => onDownload(buildBackupJson(budgets), "json", "application/json")}
        disabled={budgets.length === 0}
      >
        <BackupIcon name="json" />
        {t("backup.exportJson")}
      </button>
      <button
        class="backup-btn"
        onclick={() => onDownload(`\uFEFF${toBudgetsCsv(budgets)}`, "csv", "text/csv;charset=utf-8")}
        disabled={budgets.length === 0}
      >
        <BackupIcon name="csv" />
        {t("backup.exportCsv")}
      </button>
      <button
        class="backup-btn"
        onclick={onExportPdf}
        disabled={budgets.length === 0 || exportingPdf}
      >
        <BackupIcon name="pdf" />
        {exportingPdf ? "…" : t("backup.exportPdf")}
      </button>
      {#if installPrompt.available}
        <button class="backup-btn" onclick={() => void installPrompt.prompt()}>
          <BackupIcon name="install" />
          {t("install.app")}
        </button>
      {/if}
      <button class="backup-btn primary" onclick={() => importInput?.click()}>
        <BackupIcon name="restore" />
        {t("backup.import")}
      </button>
      <input
        bind:this={importInput}
        class="sr-only"
        type="file"
        accept="application/json,.json"
        aria-label={t("backup.import")}
        onchange={onSelectImportFile}
      />
    </div>
    {#if restorePreview}
      <div class="restore-preview" aria-label={t("backup.restorePreview")} in:fade={motionFade(MOTION.base)}>
        <div class="restore-copy">
          <strong>{t("backup.restorePreview")}</strong>
          <p>
            {t("backup.restorePreviewText", { n: restorePreview.budgets.length })}
            {#if restorePreview.summary.addedIds.length > 0 || restorePreview.summary.replacedIds.length > 0}
              <span class="restore-breakdown">
                ({t("backup.restoreSummaryNew", { n: restorePreview.summary.addedIds.length })} · {t("backup.restoreSummaryReplace", { n: restorePreview.summary.replacedIds.length })})
              </span>
            {/if}
          </p>
          <small>{restorePreview.budgets.map((b) => b.title).join(" · ")}</small>
        </div>
        <div class="restore-actions">
          <button class="backup-btn" onclick={onCancelRestore}>
            <BackupIcon name="cancel" />
            {t("backup.restoreCancel")}
          </button>
          <button class="backup-btn primary" onclick={onConfirmRestore}>
            <BackupIcon name="confirm" />
            {t("backup.restoreConfirm")}
          </button>
        </div>
      </div>
    {/if}
  </section>
{/if}

<style>
  .backup-panel { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 1rem 1.5rem; padding: 1.1rem 1.5rem; background: var(--surface); border: 1px solid var(--surface-border); border-radius: var(--radius-md); box-shadow: var(--shadow-sm); }
  .backup-copy { flex: 1 1 280px; min-width: 0; }
  .backup-copy-lines { margin-top: 0.2rem; max-width: 100%; }
  .backup-copy-extra { display: block; }
  .backup-actions { flex: 0 1 auto; display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .backup-copy h2 { font-size: 0.9rem; font-weight: 800; margin-bottom: 0.2rem; }
  .backup-copy p, .backup-copy small { display: block; font-size: 0.78rem; color: var(--text-tertiary); }
  .backup-copy small { margin-top: 0.15rem; font-size: 0.72rem; }
  .backup-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; padding: 0.55rem 0.9rem; border: 1px solid var(--surface-border); border-radius: var(--radius-sm); background: var(--bg-muted); color: var(--text-primary); font-size: 0.78rem; font-weight: 700; cursor: pointer; transition: transform var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out); }
  .backup-btn:hover:not(:disabled) { transform: translateY(-1px); border-color: var(--accent-teal); }
  .backup-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .backup-btn.primary { background: var(--accent-teal); border-color: var(--accent-teal); color: var(--on-accent); }
  .backup-skel-btn { width: var(--btn-w, 136px); height: 2.225rem; }
  .restore-preview { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem 1rem; padding: 0.9rem 1rem; background: var(--accent-teal-light); border: 1px solid var(--accent-teal); border-radius: var(--radius-sm); }
  .restore-copy { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.82rem; }
  .restore-copy p { margin: 0; }
  .restore-breakdown { font-weight: 700; color: var(--accent-teal); }
  .restore-copy small { color: var(--text-secondary); }
  .restore-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }

  @media (max-width: 1000px) {
    .backup-copy-extra { display: none; }
  }
  @media (max-width: 768px) {
    .backup-copy-extra { display: block; }
  }
  @media (max-width: 640px) {
    .backup-panel { display: block; padding: 1rem; }
    .backup-copy { margin-bottom: 0.9rem; }
    .backup-copy h2 { font-size: 1rem; }
    .backup-copy p { line-height: 1.45; }
    .backup-copy small { line-height: 1.35; }
    .backup-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
    .backup-btn { width: 100%; min-height: 44px; padding: 0.65rem 0.7rem; font-size: 0.8rem; line-height: 1.25; text-align: left; white-space: normal; }
    .backup-btn :global(svg) { flex-shrink: 0; }
    .backup-actions > .backup-btn.primary { grid-column: 1 / -1; justify-content: center; }
    .backup-skel-btn { width: 100%; height: 44px; }
    .backup-skel-btn.primary-span { grid-column: 1 / -1; }
    .restore-preview { margin-top: 0.9rem; flex-direction: column; align-items: stretch; gap: 0.8rem; padding: 0.85rem; }
    .restore-copy small { overflow-wrap: anywhere; }
    .restore-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .restore-actions .backup-btn { justify-content: center; }
  }

  @media (max-width: 380px) {
    .backup-actions, .restore-actions { grid-template-columns: 1fr; }
    .backup-actions > .backup-btn.primary,
    .backup-skel-btn.primary-span { grid-column: auto; }
  }
</style>
