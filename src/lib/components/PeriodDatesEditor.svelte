<script lang="ts">
  import { slide } from "svelte/transition";
  import { MOTION, motionFade } from "#lib/motion";
  import { formatPeriod } from "#lib/types";
  import { lang, t } from "#lib/i18n.svelte";
  import { toastError, toastSuccess } from "#lib/toast.svelte";

  interface Props {
    periodLabel: string;
    periodStart: string;
    periodEnd: string;
    readOnly?: boolean;
    onSave: (start: string, end: string, formattedPeriod: string) => Promise<boolean>;
  }

  let { periodLabel, periodStart, periodEnd, readOnly = false, onSave }: Props = $props();

  let open = $state(false);
  let draftStart = $state("");
  let draftEnd = $state("");
  let saving = $state(false);

  const locale = $derived(lang.value === "id" ? "id-ID" : "en-US");
  const invalidRange = $derived(Boolean(draftStart && draftEnd && draftEnd < draftStart));

  function openEditor() {
    if (readOnly) return;
    draftStart = periodStart;
    draftEnd = periodEnd;
    open = true;
  }

  async function save() {
    if (saving || !draftStart || !draftEnd || invalidRange) return;
    saving = true;
    const formatted = formatPeriod(draftStart, draftEnd, locale);
    const ok = await onSave(draftStart, draftEnd, formatted);
    saving = false;
    if (ok) {
      open = false;
      toastSuccess(t("month.periodSaved"));
    } else {
      toastError(t("toast.saveFailed"));
    }
  }
</script>

<div class="period-row">
  <p class="page-subtitle">{periodLabel}</p>
  {#if !readOnly && !open}
    <button
      type="button"
      class="period-edit-btn"
      aria-label={t("month.editPeriod")}
      title={t("month.editPeriod")}
      onclick={openEditor}
    >
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </button>
  {/if}
</div>

{#if open && !readOnly}
  <div class="period-editor" in:slide={motionFade(MOTION.fast)}>
    <div class="period-fields">
      <label class="period-field">
        <span>{t("month.periodStart")}</span>
        <input type="date" bind:value={draftStart} disabled={saving} />
      </label>
      <label class="period-field">
        <span>{t("month.periodEnd")}</span>
        <input type="date" bind:value={draftEnd} disabled={saving} />
      </label>
    </div>
    {#if invalidRange}
      <p class="field-hint">{t("month.periodInvalidRange")}</p>
    {/if}
    <div class="period-actions">
      <button type="button" class="btn-save" disabled={saving || invalidRange || !draftStart || !draftEnd} onclick={save}>
        {saving ? t("expense.saving") : t("month.periodSave")}
      </button>
      <button type="button" class="btn-cancel" disabled={saving} onclick={() => (open = false)}>
        {t("month.periodCancel")}
      </button>
    </div>
  </div>
{/if}

<style>
  .period-row { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
  .page-subtitle {
    font-size: 0.85rem; color: var(--text-tertiary);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .period-edit-btn {
    display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: var(--radius-xs);
    background: transparent; color: var(--text-tertiary); flex-shrink: 0;
    transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
  }
  .period-edit-btn:hover { background: var(--bg-muted); color: var(--text-primary); }

  .period-editor {
    margin-top: 0.55rem; padding: 0.75rem 0.9rem;
    background: var(--surface); border: 1px solid var(--surface-border);
    border-radius: var(--radius-md); box-shadow: var(--shadow-sm);
    display: flex; flex-direction: column; gap: 0.55rem; max-width: 420px;
  }
  .period-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.6rem; }
  .period-field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
  .period-field span { font-size: var(--fs-caption); font-weight: 700; color: var(--text-secondary); }
  .period-field input {
    width: 100%; min-width: 0; padding: 0.4rem 0.55rem;
    border: 1px solid var(--surface-border); border-radius: var(--radius-sm);
    background: var(--bg); color: var(--text-primary); font: inherit; font-size: 0.82rem;
  }
  .period-field input:focus { outline: none; border-color: var(--accent-gold); box-shadow: var(--focus-ring-gold); }
  .period-actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
  .btn-save { padding: 0.4rem 0.85rem; border-radius: var(--radius-sm); background: var(--text-primary); color: var(--bg); font-size: 0.78rem; font-weight: 600; }
  .btn-save:disabled { opacity: 0.4; cursor: not-allowed; }
  .btn-cancel { padding: 0.4rem 0.85rem; border-radius: var(--radius-sm); background: transparent; border: 1px solid var(--surface-border); color: var(--text-secondary); font-size: 0.78rem; font-weight: 600; }
  .btn-cancel:hover:not(:disabled) { background: var(--bg-muted); }

  @media (max-width: 480px) {
    .period-fields { grid-template-columns: 1fr; }
  }
</style>
