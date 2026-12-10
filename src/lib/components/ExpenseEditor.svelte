<script lang="ts">
  import { fade } from "svelte/transition";
  import { MOTION, motionFade } from "#lib/motion";
  import { t } from "#lib/i18n.svelte";
  import type { ExpenseItem } from "#lib/types";

  export interface DateOption {
    value: string;
    relative: string;
    detail: string;
  }

  export interface MoveTarget {
    label: string;
    onMove: () => void;
  }

  interface Props {
    mode: "add" | "edit";
    nameText: string;
    amountText: string;
    draft: ExpenseItem;
    amountInput: string;
    hasName: boolean;
    hasAmount: boolean;
    canCommit: boolean;
    saving?: boolean;
    withMethod?: boolean;
    methodBase: string;
    methodChannel: string;
    methodLegacy: string;
    methodBaseOptions: { value: string; label: string }[];
    methodChannelOptions: readonly string[];
    channelLabel: string;
    needsChannel: boolean;
    withDate?: boolean;
    isPastPeriod: boolean;
    dateOptions: DateOption[];
    dateFloor: string;
    dateCeiling: string;
    todayValue: string;
    moveTargets?: MoveTarget[];
    focusEditor: (node: HTMLInputElement) => { destroy: () => void };
    onAmountInput: (event: Event) => void;
    onMethodBaseChange: () => void;
    onPickDate: (value: string) => void;
    dateSummary: (value: string | undefined) => string;
    relativeLabel: (value: string | undefined) => string;
    formatFullDate: (value: string | undefined) => string;
    onCommit: () => void;
    onCancel: () => void;
  }

  let {
    mode,
    nameText,
    amountText,
    draft = $bindable(),
    amountInput,
    hasName,
    hasAmount,
    canCommit,
    saving = false,
    withMethod = false,
    methodBase = $bindable(),
    methodChannel = $bindable(),
    methodLegacy,
    methodBaseOptions,
    methodChannelOptions,
    channelLabel,
    needsChannel,
    withDate = false,
    isPastPeriod,
    dateOptions,
    dateFloor,
    dateCeiling,
    todayValue,
    moveTargets = [],
    focusEditor,
    onAmountInput,
    onMethodBaseChange,
    onPickDate,
    dateSummary,
    relativeLabel,
    formatFullDate,
    onCommit,
    onCancel
  }: Props = $props();
</script>

<div class="editor">
  <div class="editor-fields">
    <label class="field">
      <span>{nameText}</span>
      <input
        type="text"
        use:focusEditor
        bind:value={draft.name}
        placeholder={t("expense.namePlaceholder")}
        disabled={saving}
        onkeydown={(e) => e.key === "Enter" && onCommit()}
      />
      {#if !hasName}
        <span class="editor-hint" transition:fade={motionFade(MOTION.fast)}>{t("expense.nameRequired")}</span>
      {/if}
    </label>
    <label class="field">
      <span>{amountText}</span>
      <input
        class="amount-input"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        value={amountInput}
        oninput={onAmountInput}
        placeholder="0"
        disabled={saving}
        onkeydown={(e) => e.key === "Enter" && onCommit()}
      />
      {#if !hasAmount}
        <span class="editor-hint" transition:fade={motionFade(MOTION.fast)}>{t("expense.amountRequired")}</span>
      {/if}
    </label>
    {#if withMethod}
      <label class="field method-field" class:wide={!needsChannel}>
        <span>{t("expense.method")}</span>
        <select bind:value={methodBase} onchange={onMethodBaseChange} disabled={saving}>
          {#if methodLegacy && !methodBase}
            <option value="">{methodLegacy}</option>
          {/if}
          {#each methodBaseOptions as option (option.value)}
            <option value={option.value}>{option.label}</option>
          {/each}
        </select>
      </label>
      {#if needsChannel}
        <label class="field method-field">
          <span>{channelLabel}</span>
          <select bind:value={methodChannel} disabled={saving}>
            <option value="">{t("expense.methodChannelAny")}</option>
            {#each methodChannelOptions as channel (channel)}
              <option value={channel}>{channel}</option>
            {/each}
          </select>
        </label>
      {/if}
    {/if}
    {#if withDate}
      {#if isPastPeriod}
        <label class="field date-field">
          <span>{t("expense.date")}</span>
          <input
            type="date"
            bind:value={draft.date}
            min={dateFloor}
            max={dateCeiling}
            disabled={saving}
          />
          <span class="date-preview field-hint">
            {#if draft.date}
              🗓 {dateSummary(draft.date)}
            {:else}
              {t("expense.noDate")}
            {/if}
          </span>
        </label>
      {:else}
        <div class="field date-field">
          <span>{t("expense.date")}</span>
          <div class="date-quick" role="group" aria-label={t("expense.date")}>
            {#each dateOptions as option (option.value)}
              <button
                type="button"
                class="date-chip"
                class:active={draft.date === option.value}
                disabled={saving}
                onclick={() => onPickDate(option.value)}
                title={option.detail}
              >
                <span class="date-chip-relative">{option.relative}</span>
              </button>
            {/each}
          </div>
          <label class="date-custom">
            <span class="date-custom-label">{t("expense.dateOther")}</span>
            <input
              type="date"
              bind:value={draft.date}
              min={dateFloor}
              max={todayValue}
              disabled={saving}
            />
          </label>
          <span class="date-preview field-hint">
            {#if draft.date}
              🗓 {relativeLabel(draft.date)} · {formatFullDate(draft.date)}
            {:else}
              {t("expense.noDate")}
            {/if}
          </span>
        </div>
      {/if}
    {/if}
  </div>
  <div class="editor-actions">
    {#if mode === "edit" && moveTargets.length > 0}
      <div class="editor-move">
        {#each moveTargets as target (target.label)}
          <button
            type="button"
            class="btn-move"
            disabled={!canCommit || saving}
            onclick={target.onMove}
            title={t("expense.moveTo", { target: target.label })}
          >
            ⇄ {t("expense.moveTo", { target: target.label })}
          </button>
        {/each}
      </div>
    {/if}
    <div class="editor-commit">
      <button type="button" class="btn-save" onclick={onCommit} disabled={!canCommit || saving}>
        {saving ? t("expense.saving") : mode === "add" ? t("expense.add") : t("expense.saveChanges")}
      </button>
      <button type="button" class="btn-cancel" onclick={onCancel} disabled={saving}>{t("expense.cancel")}</button>
    </div>
  </div>
</div>

<style>
  .editor { padding: 1rem 1.25rem; background: var(--bg); border-bottom: 1px solid var(--surface-border); }
  .editor-fields { display: grid; grid-template-columns: 1.4fr 1fr; gap: 0.75rem; }
  .field { display: flex; flex-direction: column; gap: 0.3rem; }
  .field > span:first-child { font-size: 0.7rem; font-weight: 700; color: var(--text-secondary); }
  .field input { width: 100%; padding: 0.55rem 0.75rem; border: 1px solid var(--surface-border); border-radius: var(--radius-sm); background: var(--surface); font-size: 0.875rem; color: var(--text-primary); }
  .field input:focus { outline: none; border-color: var(--accent-gold); box-shadow: var(--focus-ring-gold); }
  .field input.amount-input { font-variant-numeric: tabular-nums; font-weight: 600; letter-spacing: 0.01em; }

  .field select {
    width: 100%;
    padding: 0.55rem 2.1rem 0.55rem 0.75rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--radius-sm);
    background-color: var(--surface);
    font-size: 0.875rem;
    color: var(--text-primary);
    appearance: none;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23807a74' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right 0.65rem center;
    background-size: 14px;
    cursor: pointer;
    text-overflow: ellipsis;
  }
  .field select:focus { outline: none; border-color: var(--accent-gold); box-shadow: var(--focus-ring-gold); }
  .method-field.wide { grid-column: 1 / -1; }

  .date-field { grid-column: 1 / -1; }
  .date-quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.4rem; }
  .date-chip {
    display: inline-flex; align-items: center; justify-content: center;
    padding: 0.4rem 0.15rem;
    border: 1px solid var(--surface-border);
    border-radius: var(--radius-pill);
    background: var(--bg-muted);
    color: var(--text-secondary);
    font-size: 0.7rem; font-weight: 700; line-height: 1.2;
  }
  .date-chip:hover { border-color: var(--accent-gold); }
  .date-chip.active {
    border-color: var(--accent-gold);
    background: var(--accent-gold-light);
    color: var(--text-primary);
  }
  .date-custom { display: flex; align-items: center; gap: 0.5rem; margin-top: 0.45rem; }
  .date-custom-label { font-size: var(--fs-caption); font-weight: 600; color: var(--text-tertiary); white-space: nowrap; }
  .date-custom input { flex: 1; padding: 0.4rem 0.6rem; border: 1px solid var(--surface-border); border-radius: var(--radius-sm); background: var(--surface); font-size: 0.8rem; color: var(--text-primary); }
  .date-custom input:focus { outline: none; border-color: var(--accent-gold); box-shadow: var(--focus-ring-gold); }
  .date-field > input[type="date"] { width: 100%; min-height: 44px; }
  .date-preview { margin-top: 0.45rem; }

  .editor-actions {
    display: flex; flex-wrap: wrap; gap: 0.6rem; justify-content: flex-end; align-items: center;
    margin-top: 0.85rem;
  }
  .editor-move { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-right: auto; }
  .editor-commit { display: flex; gap: 0.6rem; align-items: center; margin-left: auto; }
  .editor-hint { font-size: var(--fs-caption); font-weight: 600; color: var(--accent-gold); }

  .btn-move {
    padding: 0.45rem 0.75rem; border-radius: var(--radius-sm);
    background: var(--bg-muted); border: 1px solid var(--surface-border);
    color: var(--text-secondary); font-size: 0.75rem; font-weight: 600;
  }
  .btn-move:hover:not(:disabled) { border-color: var(--accent-teal); color: var(--accent-teal); }
  .btn-move:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn-save { padding: 0.5rem 1.05rem; border-radius: var(--radius-sm); background: var(--text-primary); color: var(--bg); font-size: 0.8rem; font-weight: 600; }
  .btn-save:hover:not(:disabled) { opacity: 0.88; }
  .btn-save:disabled { opacity: 0.4; cursor: not-allowed; }
  .btn-cancel { padding: 0.5rem 1.05rem; border-radius: var(--radius-sm); background: transparent; border: 1px solid var(--surface-border); color: var(--text-secondary); font-size: 0.8rem; font-weight: 600; }
  .btn-cancel:hover:not(:disabled) { background: var(--bg-muted); }

  @media (max-width: 640px) {
    .editor-fields { grid-template-columns: 1fr; }
    .method-field.wide { grid-column: auto; }
  }
</style>
