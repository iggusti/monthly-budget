/**
 * Reusable browser DOM actions and viewport helpers shared across components.
 */

/** Move a fixed overlay element to `document.body` so ancestor transforms cannot trap it. */
export function portalToBody(node: HTMLElement) {
  if (typeof document === "undefined") return {};
  document.body.appendChild(node);
  return {
    destroy() {
      node.remove();
    }
  };
}

/** Current height (px) occupied by an on-screen mobile keyboard, or 0. */
export function keyboardInset(): number {
  if (typeof window === "undefined") return 0;
  const viewport = window.visualViewport;
  if (!viewport) return 0;
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
}

/** Trap focus inside a modal dialog, handle Escape, and restore focus on close. */
export function modalDialog(node: HTMLElement, onEscape: () => void) {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const firstBtn = node.querySelector<HTMLElement>("button, [tabindex]");
  (firstBtn ?? node).focus({ preventScroll: true });

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onEscape();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [
      ...node.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  node.addEventListener("keydown", handleKeydown);
  return {
    destroy() {
      node.removeEventListener("keydown", handleKeydown);
      previous?.focus({ preventScroll: true });
    }
  };
}
