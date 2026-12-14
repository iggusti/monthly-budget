/**
 * Best-effort audit trail for user-triggered Firebase actions.
 *
 * Every action writes a small `notification-outbox` job of kind `activity`.
 * The scheduled sender turns it into a Telegram card, using the same device
 * list as budget changes so the person who performed the action is skipped.
 * A failed queue write is logged but never breaks the action it describes.
 */

import { auth, NOTIFICATIONS_COLLECTION, getFirestoreApi } from "./firebase";
import { awaitWriteOrOfflineQueue } from "./offline.svelte";

export type ActivityAction =
  | "budget.save"
  | "budget.delete"
  | "auth.login"
  | "auth.logout"
  | "notify.enable"
  | "notify.disable"
  | "notify.language"
  | "backup.restore";

export type ActivityOutcome = "success" | "error";

/** Append a pending job document to `notification-outbox` (offline-safe). */
export async function writeOutboxJob(prefix: string, fields: Record<string, unknown>): Promise<void> {
  const { db, doc, setDoc } = await getFirestoreApi();
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  const id = `${prefix}-${Date.now()}-${random}`;
  await awaitWriteOrOfflineQueue(
    setDoc(doc(db, NOTIFICATIONS_COLLECTION, id), {
      ...fields,
      createdAt: new Date().toISOString(),
      status: "pending",
      attempts: 0
    })
  );
}

export async function logActivity(input: {
  action: ActivityAction;
  outcome: ActivityOutcome;
  detail?: string;
  monthId?: string | null;
  editorUid?: string | null;
  editorRecipient?: "husband" | "wife" | null;
  error?: unknown;
}): Promise<void> {
  try {
    await writeOutboxJob(input.monthId || "activity", {
      kind: "activity",
      action: input.action,
      outcome: input.outcome,
      detail: input.detail || "",
      monthId: input.monthId || null,
      editorUid: input.editorUid ?? auth.currentUser?.uid ?? null,
      ...(input.editorRecipient ? { editorRecipient: input.editorRecipient } : {}),
      error: input.error ? String(input.error).slice(0, 300) : null
    });
  } catch (error) {
    console.error("Failed to queue activity notification:", error);
  }
}
