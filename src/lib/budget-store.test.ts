import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyBudget, type MonthBudget } from "./types";

const store = new Map<string, Record<string, unknown>>();
const outbox = new Map<string, Record<string, unknown>>();
const setDocMock = vi.fn(async (ref: { col: string; id: string }, data: Record<string, unknown>) => {
  const target = ref.col === "notification-outbox" ? outbox : store;
  const existing = target.get(ref.id) ?? {};
  target.set(ref.id, { ...existing, ...data });
});
const getDocMock = vi.fn(async (ref: { col: string; id: string }) => {
  const data = store.get(ref.id);
  return { exists: () => Boolean(data), data: () => data };
});
const getDocsMock = vi.fn(async () => ({
  docs: [...store.entries()].map(([id, data]) => ({ id, data: () => data }))
}));
const runTransactionMock = vi.fn(
  async (_db: unknown, fn: (tx: { get: typeof getDocMock; set: typeof setDocMock }) => Promise<unknown>) =>
    fn({ get: getDocMock, set: setDocMock })
);

vi.mock("./firebase", () => ({
  auth: {
    currentUser: { uid: "device-1" },
    authStateReady: vi.fn(async () => {})
  },
  BUDGET_COLLECTION: "budget",
  NOTIFICATIONS_COLLECTION: "notification-outbox",
  getFirestoreApi: vi.fn(async () => ({
    db: {},
    doc: (_db: unknown, col: string, id: string) => ({ col, id }),
    collection: (_db: unknown, col: string) => ({ col }),
    getDoc: getDocMock,
    getDocs: getDocsMock,
    setDoc: setDocMock,
    deleteDoc: vi.fn(async () => {}),
    runTransaction: runTransactionMock
  }))
}));

vi.mock("./auth", () => ({
  ensureAuthSession: vi.fn(async () => "device-1")
}));

vi.mock("./offline.svelte", () => ({
  network: { online: true },
  awaitWriteOrOfflineQueue: vi.fn(async (writePromise: Promise<unknown>) => {
    await writePromise;
  })
}));

describe("budget-store", () => {
  beforeEach(() => {
    store.clear();
    outbox.clear();
    vi.clearAllMocks();
  });

  it("caches month ids across fetchMonthIds calls", async () => {
    const b1 = createEmptyBudget("2026-10");
    const b2 = createEmptyBudget("2026-11");
    store.set("2026-10", b1 as unknown as Record<string, unknown>);
    store.set("2026-11", b2 as unknown as Record<string, unknown>);

    const { fetchMonthIds } = await import("./budget-store");
    const first = await fetchMonthIds(true);
    const second = await fetchMonthIds();

    expect(first).toEqual(["2026-10", "2026-11"]);
    expect(second).toEqual(["2026-10", "2026-11"]);
    expect(getDocsMock).toHaveBeenCalledTimes(1);
  });

  it("skips queueing individual outbox jobs when saveBudget({ notify: false }) is used", async () => {
    const { saveBudget } = await import("./budget-store");
    const b = createEmptyBudget("2026-09");
    await saveBudget(b, { notify: false });

    expect(store.get("2026-09")?.lastEditBy).toBe("device-1");
    expect(outbox.size).toBe(0);
  });

  it("merges concurrent changes against the latest server document in mutateBudget", async () => {
    const serverBudget: MonthBudget = {
      ...createEmptyBudget("2026-10"),
      husbandFixed: [{ id: "h1", name: "Rent", amount: 2_000_000 }],
      wifeFixed: [{ id: "w1", name: "Internet", amount: 300_000 }]
    };
    store.set("2026-10", serverBudget as unknown as Record<string, unknown>);

    const staleClient = createEmptyBudget("2026-10");
    const { mutateBudget } = await import("./budget-store");
    const result = await mutateBudget(
      "2026-10",
      (latest) => ({ ...latest, wifeIncome: 7_500_000 }),
      staleClient
    );

    expect(result.wifeIncome).toBe(7_500_000);
    expect(result.husbandFixed).toHaveLength(1);
    expect(result.wifeFixed).toHaveLength(1);
    expect(runTransactionMock).toHaveBeenCalledTimes(1);
    expect(outbox.size).toBe(1);
  });

  it("createBudgetIfMissing does not overwrite an existing server budget", async () => {
    const existing: MonthBudget = {
      ...createEmptyBudget("2026-12"),
      husbandIncome: 12_000_000,
      husbandFixed: [{ id: "h1", name: "Rent", amount: 2_500_000 }]
    };
    store.set("2026-12", existing as unknown as Record<string, unknown>);

    const { createBudgetIfMissing } = await import("./budget-store");
    const result = await createBudgetIfMissing("2026-12", () => createEmptyBudget("2026-12"));

    expect(result.created).toBe(false);
    expect(result.budget.husbandIncome).toBe(12_000_000);
    expect(result.budget.husbandFixed).toHaveLength(1);
    expect(outbox.size).toBe(0);
  });
});
