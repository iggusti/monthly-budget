<script lang="ts">
  import { formatCurrency, type ExpenseItem } from "#lib/types";
  import { highlightSegments } from "#lib/search";
  import { t } from "#lib/i18n.svelte";

  interface Props {
    item: ExpenseItem;
    checkboxable?: boolean;
    checkboxesDisabled?: boolean;
    readOnly?: boolean;
    noRowShift?: boolean;
    singleEntry?: boolean;
    isEditing?: boolean;
    isDraggable?: boolean;
    withDate?: boolean;
    dateBadge?: string;
    dateFull?: string;
    highlightedQuery?: string;
    onPointerDown: (event: PointerEvent) => void;
    onToggleCheck: (event: Event) => void;
    onStartEdit: () => void;
    onAskRemove: () => void;
  }

  let {
    item,
    checkboxable = false,
    checkboxesDisabled = false,
    readOnly = false,
    noRowShift = false,
    singleEntry = false,
    isEditing = false,
    isDraggable = false,
    withDate = false,
    dateBadge = "",
    dateFull = "",
    highlightedQuery = "",
    onPointerDown,
    onToggleCheck,
    onStartEdit,
    onAskRemove
  }: Props = $props();

  const segments = $derived(highlightSegments(item.name, highlightedQuery));
</script>

<li
  class="item"
  class:editing={isEditing}
  class:checked={item.checked}
  class:no-shift={noRowShift}
  class:draggable={isDraggable}
  onpointerdown={onPointerDown}
>
  <span class="item-left">
    {#if isDraggable}
      <span class="drag-handle" aria-hidden="true" title={t("expense.dragToMove")}>⠿</span>
    {/if}
    {#if checkboxable}
      <label
        class="check"
        title={checkboxesDisabled
          ? t("expense.checkLocked")
          : item.checked
            ? t("expense.markUnpaid")
            : t("expense.markPaid")}
      >
        <input
          type="checkbox"
          checked={item.checked}
          disabled={readOnly || checkboxesDisabled}
          aria-label={item.checked ? t("expense.markUnpaid") : t("expense.markPaid")}
          onchange={(e) => onToggleCheck(e)}
        />
        <span class="checkmark"></span>
      </label>
    {/if}
    <span class="item-name">
      <span class="item-name-text">
        {#each segments as segment}{#if segment.match}<mark>{segment.text}</mark>{:else}{segment.text}{/if}{/each}
      </span>
      {#if item.method}<span class="tag">{item.method}</span>{/if}
      {#if withDate && item.date}
        <span class="date-badge" title={dateFull}>
          <span class="date-badge-relative">{dateBadge}</span>
          <span class="date-badge-detail">{dateFull}</span>
        </span>
      {/if}
    </span>
  </span>
  <span class="item-right">
    <span class="item-amount">{formatCurrency(item.amount)}</span>
    {#if !readOnly}
      <button class="icon-btn" title={t("expense.edit")} aria-label={t("expense.edit")} onclick={onStartEdit}>
        <svg viewBox="0 0 24 24" class="icon-btn-svg" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
      {#if !singleEntry}
        <button class="icon-btn danger" title={t("expense.delete")} aria-label={t("expense.delete")} onclick={onAskRemove}>✕</button>
      {/if}
    {/if}
  </span>
</li>

<style>
  .item {
    display: flex; align-items: center; justify-content: space-between; gap: 0.85rem;
    padding: 0.7rem 1.25rem; border-bottom: 1px solid var(--bg-muted);
    transition: background var(--dur-fast) var(--ease-out), padding-left var(--dur-base) var(--ease-out);
  }
  .item.draggable { cursor: grab; }
  .item.draggable:active { cursor: grabbing; }
  .item:last-child { border-bottom: none; }
  .item:hover { background: var(--bg); padding-left: 1.5rem; }
  .item.no-shift:hover { padding-left: 1.25rem; }
  .item.editing { background: color-mix(in srgb, var(--accent-gold) 8%, transparent); }
  .item.checked .item-name { text-decoration: line-through; color: var(--text-tertiary); }
  .item.checked .item-amount { color: var(--text-tertiary); }
  .item-left { display: flex; align-items: center; gap: 0.6rem; min-width: 0; flex: 1; }
  .drag-handle {
    flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 6px;
    color: var(--text-tertiary); font-size: 15px; line-height: 1;
    cursor: grab; touch-action: none; user-select: none;
    transition: background var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
  }
  .drag-handle:hover { background: var(--bg-muted); color: var(--text-primary); }
  .check { display: inline-flex; align-items: center; cursor: pointer; flex-shrink: 0; }
  .check input { position: absolute; opacity: 0; width: 0; height: 0; }
  .checkmark {
    width: 18px; height: 18px; border-radius: 5px;
    border: 2px solid var(--surface-border); background: var(--surface);
    display: inline-flex; align-items: center; justify-content: center;
    transition: background var(--dur-base) var(--ease-out), border-color var(--dur-base) var(--ease-out), transform var(--dur-base) var(--ease-spring);
    font-size: 11px; color: var(--on-accent);
  }
  .check:hover .checkmark { border-color: var(--accent-gold); transform: scale(1.08); }
  .check:active .checkmark { transform: scale(0.92); }
  .check input:checked + .checkmark { background: var(--accent-teal); border-color: var(--accent-teal); }
  .check input:checked + .checkmark::after { content: "✓"; animation: popIn var(--dur-base) var(--ease-spring) backwards; }
  .item-name { font-size: 0.86rem; font-weight: 500; display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; min-width: 0; overflow-wrap: anywhere; }
  .item-name-text mark {
    background: var(--accent-gold);
    color: var(--on-accent);
    padding: 0 0.15rem;
    border-radius: 2px;
    font-weight: 600;
  }
  .tag { font-size: 0.68rem; font-weight: 600; padding: 0.12rem 0.45rem; border-radius: 4px; background: color-mix(in srgb, var(--accent-blue) 10%, transparent); color: var(--accent-blue-ink); }
  .date-badge {
    display: inline-flex; align-items: center; gap: 0.35rem;
    font-size: 0.66rem; font-weight: 600;
    padding: 0.12rem 0.5rem;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--accent-gold) 12%, transparent);
    color: var(--accent-gold);
    border: 1px solid color-mix(in srgb, var(--accent-gold) 30%, transparent);
    white-space: nowrap;
  }
  .date-badge-relative { font-weight: 700; }
  .date-badge-detail {
    font-weight: 500; color: var(--text-tertiary);
    padding-left: 0.35rem;
    border-left: 1px solid color-mix(in srgb, var(--accent-gold) 30%, transparent);
  }
  :global(.rose) .date-badge {
    background: color-mix(in srgb, var(--accent-rose) 12%, transparent);
    color: var(--accent-rose);
    border-color: color-mix(in srgb, var(--accent-rose) 30%, transparent);
  }
  :global(.rose) .date-badge-detail { border-left-color: color-mix(in srgb, var(--accent-rose) 30%, transparent); }
  :global(.blue) .date-badge {
    background: color-mix(in srgb, var(--accent-blue) 12%, transparent);
    color: var(--accent-blue);
    border-color: color-mix(in srgb, var(--accent-blue) 30%, transparent);
  }
  :global(.blue) .date-badge-detail { border-left-color: color-mix(in srgb, var(--accent-blue) 30%, transparent); }
  .item-right { display: flex; align-items: center; gap: 0.6rem; flex-shrink: 0; }
  .item-amount { font-size: 0.86rem; font-weight: 600; color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .icon-btn { width: 26px; height: 26px; border-radius: var(--radius-sm); background: transparent; color: var(--text-tertiary); font-size: 0.75rem; display: flex; align-items: center; justify-content: center; }
  .icon-btn-svg { width: 14px; height: 14px; }
  .icon-btn:hover { background: var(--bg-muted); color: var(--text-primary); }
  .icon-btn.danger:hover { background: var(--danger-light); color: var(--danger); }

  @media (max-width: 640px) {
    .item { padding: 0.7rem 1rem; gap: 0.6rem; }
    .item-right { gap: 0.5rem; }
  }
</style>
