import {
  auth,
  BUDGET_COLLECTION,
  NOTIFICATIONS_COLLECTION,
  getFirestoreApi
} from "./firebase";
import { ensureAuthSession } from "./auth";
import { awaitWriteOrOfflineQueue, network } from "./offline.svelte";
import { normalizeBudget, withExpenseTimestamps, type MonthBudget } from "./types";
import { logActivity } from "./activity";

export interface SaveBudgetOptions {
  /** Set `false` for multi-month backup restores (logs one summary activity instead). */
  notify?: boolean;
}

/**
 * Lightweight cache of stored month IDs (chronological, oldest first) so
 * month-to-month navigation does not re-fetch every full budget document on
 * each click.
 */
let cachedMonthIds: string[] | null = null;

function rememberMonthIds(ids: Iterable<string>): string[] {
  const sorted = [...new Set(ids)].sort();
  cachedMonthIds = sorted;
  return sorted;
}

function addCachedMonthId(id: string): void {
  if (!cachedMonthIds) return;
  if (!cachedMonthIds.includes(id)) {
    cachedMonthIds = [...cachedMonthIds, id].sort();
  }
}

function removeCachedMonthId(id: string): void {
  if (!cachedMonthIds) return;
  cachedMonthIds = cachedMonthIds.filter((entry) => entry !== id);
}

/**
 * Queue one push job for the scheduled sender. This is best-effort: a failed
 * queue write is logged but never fails the budget write it describes.
 */
async function enqueueNotification(job: {
  monthId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  editorUid: string | null;
  action?: "budget.save" | "budget.delete";
  detail?: string;
}): Promise<void> {
  try {
    const { db, doc, setDoc } = await getFirestoreApi();
    const random =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : Math.random().toString(36).slice(2);
    const id = `${job.monthId}-${Date.now()}-${random}`;
    await awaitWriteOrOfflineQueue(
      setDoc(doc(db, NOTIFICATIONS_COLLECTION, id), {
        ...job,
        kind: "budget",
        outcome: "success",
        action: job.action || "budget.save",
        detail: job.detail || "",
        createdAt: new Date().toISOString(),
        status: "pending",
        attempts: 0
      })
    );
  } catch (error) {
    console.error("Failed to queue push notification:", error);
    await logActivity({
      action: job.action || "budget.save",
      outcome: "error",
      monthId: job.monthId,
      detail: job.detail || "Failed to queue notification",
      editorUid: job.editorUid,
      error
    });
  }
}

/** Normalise query results into budgets, newest first. */
function toBudgetList(docs: { id: string; data: () => Partial<MonthBudget> }[]): MonthBudget[] {
  const list = docs
    .map((entry) => normalizeBudget(entry.id, entry.data()))
    .sort((a, b) => b.id.localeCompare(a.id));
  rememberMonthIds(list.map((entry) => entry.id));
  return list;
}

/** Fetch a single month budget. Returns an empty (normalised) budget when missing. */
export async function fetchBudget(id: string): Promise<MonthBudget> {
  try {
    await ensureAuthSession();
    const { db, doc, getDoc } = await getFirestoreApi();
    const snapshot = await getDoc(doc(db, BUDGET_COLLECTION, id));
    if (snapshot.exists()) {
      return normalizeBudget(id, snapshot.data() as Partial<MonthBudget>);
    }
  } catch (error) {
    console.error(`Failed to load budget ${id}:`, error);
  }
  return normalizeBudget(id, undefined);
}

/**
 * Whether a budget document exists for `id`.
 *
 * Used to gate the month page: a past period that was never created has no
 * page. Waits for the anonymous session to be restored first so the read is
 * not rejected before auth is ready. On any error it reports `true` (fail
 * open) rather than hiding a page that may well hold data.
 */
export async function budgetExists(id: string): Promise<boolean> {
  try {
    await ensureAuthSession();
    await auth.authStateReady();
    const { db, doc, getDoc } = await getFirestoreApi();
    const snapshot = await getDoc(doc(db, BUDGET_COLLECTION, id));
    return snapshot.exists();
  } catch (error) {
    console.error(`Failed to check budget ${id}:`, error);
    return true;
  }
}

/** Fetch every stored budget, newest first. */
export async function fetchAllBudgets(): Promise<MonthBudget[]> {
  try {
    await ensureAuthSession();
    const { db, collection, getDocs } = await getFirestoreApi();
    const snapshot = await getDocs(collection(db, BUDGET_COLLECTION));
    return toBudgetList(snapshot.docs);
  } catch (error) {
    console.error("Failed to load budgets:", error);
    return [];
  }
}

/**
 * Return stored month ids in chronological order (oldest first), reusing the
 * in-memory cache populated by previous fetches/subscriptions when available.
 */
export async function fetchMonthIds(forceRefresh = false): Promise<string[]> {
  if (!forceRefresh && cachedMonthIds) return cachedMonthIds;
  const budgets = await fetchAllBudgets();
  return rememberMonthIds(budgets.map((entry) => entry.id));
}

/**
 * Live-subscribe to a single budget document. On any change (from any user)
 * the callback receives the fresh, normalised budget. Returns an unsubscribe
 * function.
 */
export async function subscribeBudget(
  id: string,
  onChange: (_budget: MonthBudget, _exists: boolean) => void,
  onError?: (_error: unknown) => void
): Promise<() => void> {
  await ensureAuthSession();
  const { db, doc, onSnapshot } = await getFirestoreApi();
  return onSnapshot(
    doc(db, BUDGET_COLLECTION, id),
    (snapshot) => {
      if (snapshot.exists()) {
        addCachedMonthId(id);
        onChange(normalizeBudget(id, snapshot.data() as Partial<MonthBudget>), true);
      } else {
        onChange(normalizeBudget(id, undefined), false);
      }
    },
    (error) => {
      console.error(`Failed to subscribe to budget ${id}:`, error);
      onError?.(error);
    }
  );
}

/** Live-subscribe to all budget documents, newest first. Returns an unsubscribe function. */
export async function subscribeAllBudgets(
  onChange: (_budgets: MonthBudget[]) => void,
  onError?: (_error: unknown) => void
): Promise<() => void> {
  await ensureAuthSession();
  const { db, collection, onSnapshot } = await getFirestoreApi();
  return onSnapshot(
    collection(db, BUDGET_COLLECTION),
    (snapshot) => {
      onChange(toBudgetList(snapshot.docs));
    },
    (error) => {
      console.error("Failed to subscribe to budgets:", error);
      onError?.(error);
    }
  );
}

/**
 * Persist a budget, stamping the update time and the editor's uid.
 *
 * `lastEditBy` travels with the queued push job so the sender can skip the
 * device that made the change. A failed write is reported to Telegram as an
 * activity card, while the caller shows the matching toast.
 */
export async function saveBudget(
  budget: MonthBudget,
  options: SaveBudgetOptions = {}
): Promise<void> {
  const uid = (await ensureAuthSession()) ?? auth.currentUser?.uid ?? null;
  const shouldNotify = options.notify !== false;
  try {
    const { db, doc, getDoc, setDoc } = await getFirestoreApi();
    const ref = doc(db, BUDGET_COLLECTION, budget.id);

    let before: Record<string, unknown> | null = null;
    try {
      const snapshot = await getDoc(ref);
      if (snapshot.exists()) before = snapshot.data() as Record<string, unknown>;
    } catch (error) {
      console.error(`Failed to read previous state of budget ${budget.id}:`, error);
    }

    const now = new Date();
    const payload: MonthBudget = withExpenseTimestamps(
      before ? normalizeBudget(budget.id, before as Partial<MonthBudget>) : null,
      {
        ...budget,
        updatedAt: now.toISOString(),
        lastEditBy: uid
      },
      now
    );
    await awaitWriteOrOfflineQueue(setDoc(ref, payload, { merge: true }));
    addCachedMonthId(budget.id);

    if (shouldNotify) {
      await enqueueNotification({
        monthId: budget.id,
        before,
        after: payload as unknown as Record<string, unknown>,
        editorUid: uid,
        action: "budget.save",
        detail: budget.title || budget.id
      });
    }
  } catch (error) {
    await logActivity({
      action: "budget.save",
      outcome: "error",
      monthId: budget.id,
      detail: budget.title || budget.id,
      editorUid: uid,
      error
    });
    throw error;
  }
}

/**
 * Atomically apply a partial budget update against the latest server document
 * via a Firestore transaction when online, falling back to `saveBudget()` when
 * offline. Prevents two spouses editing different sections at the same time
 * from overwriting each other's lists.
 */
export async function mutateBudget(
  id: string,
  mutator: (latest: MonthBudget) => MonthBudget,
  fallbackCurrent: MonthBudget
): Promise<MonthBudget> {
  const uid = (await ensureAuthSession()) ?? auth.currentUser?.uid ?? null;
  if (!network.online) {
    const next = mutator(fallbackCurrent);
    await saveBudget(next);
    return next;
  }

  try {
    const { db, doc, runTransaction } = await getFirestoreApi();
    const ref = doc(db, BUDGET_COLLECTION, id);

    const { before, payload } = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      const rawBefore = snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null;
      const base = rawBefore ? normalizeBudget(id, rawBefore as Partial<MonthBudget>) : fallbackCurrent;
      const updated = mutator(base);
      const now = new Date();
      const stamped = withExpenseTimestamps(
        rawBefore ? normalizeBudget(id, rawBefore as Partial<MonthBudget>) : null,
        {
          ...updated,
          id,
          updatedAt: now.toISOString(),
          lastEditBy: uid
        },
        now
      );
      transaction.set(ref, stamped, { merge: true });
      return { before: rawBefore, payload: stamped };
    });

    addCachedMonthId(id);
    await enqueueNotification({
      monthId: id,
      before,
      after: payload as unknown as Record<string, unknown>,
      editorUid: uid,
      action: "budget.save",
      detail: payload.title || id
    });
    return payload;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "unavailable" || code === "failed-precondition" || !network.online) {
      const next = mutator(fallbackCurrent);
      await saveBudget(next);
      return next;
    }
    await logActivity({
      action: "budget.save",
      outcome: "error",
      monthId: id,
      detail: fallbackCurrent.title || id,
      editorUid: uid,
      error
    });
    throw error;
  }
}

/**
 * Create a budget document only if it does not exist on the server yet.
 * Prevents two family members tapping the same empty month card at once from
 * overwriting each other's initial budget.
 */
export async function createBudgetIfMissing(
  id: string,
  buildInitial: () => Promise<MonthBudget> | MonthBudget
): Promise<{ budget: MonthBudget; created: boolean }> {
  const uid = (await ensureAuthSession()) ?? auth.currentUser?.uid ?? null;
  if (!network.online) {
    const initial = await buildInitial();
    await saveBudget(initial);
    return { budget: initial, created: true };
  }

  const initial = await buildInitial();
  try {
    const { db, doc, runTransaction } = await getFirestoreApi();
    const ref = doc(db, BUDGET_COLLECTION, id);

    const outcome = await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (snapshot.exists()) {
        return {
          budget: normalizeBudget(id, snapshot.data() as Partial<MonthBudget>),
          created: false
        };
      }
      const now = new Date();
      const stamped = withExpenseTimestamps(
        null,
        {
          ...initial,
          id,
          updatedAt: now.toISOString(),
          lastEditBy: uid
        },
        now
      );
      transaction.set(ref, stamped);
      return { budget: stamped, created: true };
    });

    addCachedMonthId(id);
    if (outcome.created) {
      await enqueueNotification({
        monthId: id,
        before: null,
        after: outcome.budget as unknown as Record<string, unknown>,
        editorUid: uid,
        action: "budget.save",
        detail: outcome.budget.title || id
      });
    }
    return outcome;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "unavailable" || code === "failed-precondition" || !network.online) {
      await saveBudget(initial);
      return { budget: initial, created: true };
    }
    await logActivity({
      action: "budget.save",
      outcome: "error",
      monthId: id,
      detail: initial.title || id,
      editorUid: uid,
      error
    });
    throw error;
  }
}

/** Permanently delete a budget, reporting the outcome to the family. */
export async function deleteBudget(id: string, options: SaveBudgetOptions = {}): Promise<void> {
  const uid = (await ensureAuthSession()) ?? auth.currentUser?.uid ?? null;
  const shouldNotify = options.notify !== false;
  try {
    const { db, doc, getDoc, setDoc, deleteDoc } = await getFirestoreApi();
    const ref = doc(db, BUDGET_COLLECTION, id);

    let before: Record<string, unknown> | null = null;
    try {
      const snapshot = await getDoc(ref);
      if (snapshot.exists()) before = snapshot.data() as Record<string, unknown>;
    } catch (error) {
      console.error(`Failed to read budget ${id} before deletion:`, error);
    }

    // Stamp the deleter first: the sender only sees the queued snapshot, so it
    // needs this to know whose phone to skip.
    if (uid) {
      try {
        await awaitWriteOrOfflineQueue(
          setDoc(
            ref,
            { lastEditBy: uid, updatedAt: new Date().toISOString() },
            { merge: true }
          )
        );
      } catch (error) {
        console.error("Failed to stamp budget deletion:", error);
      }
    }

    await awaitWriteOrOfflineQueue(deleteDoc(ref));
    removeCachedMonthId(id);

    if (shouldNotify) {
      await enqueueNotification({
        monthId: id,
        before,
        after: null,
        editorUid: uid,
        action: "budget.delete",
        detail: before?.title ? String(before.title) : id
      });
    }
  } catch (error) {
    await logActivity({
      action: "budget.delete",
      outcome: "error",
      monthId: id,
      detail: id,
      editorUid: uid,
      error
    });
    throw error;
  }
}
