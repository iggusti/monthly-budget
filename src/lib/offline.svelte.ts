/**
 * Reactive online/offline state for the UI.
 *
 * Firestore keeps persistent IndexedDB caching enabled, so reads continue
 * working offline while writes queue locally until connectivity returns.
 */
export const network = $state({
  online: typeof navigator === "undefined" ? true : navigator.onLine
});

let listening = false;

/** Start listening to browser online/offline transitions (idempotent, SSR-safe). */
export function watchNetworkStatus(): () => void {
  if (typeof window === "undefined") return () => {};
  network.online = navigator.onLine;
  if (listening) return () => {};

  const update = () => {
    network.online = navigator.onLine;
  };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  listening = true;

  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
    listening = false;
  };
}

/**
 * Resolve a Firestore write cleanly even while offline: when `persistentLocalCache`
 * is active, writes hit IndexedDB immediately and only resolve their promise
 * once the server acknowledges them.
 */
export async function awaitWriteOrOfflineQueue(writePromise: Promise<unknown>): Promise<void> {
  if (!network.online) {
    void writePromise.catch((error) => {
      console.error("Deferred offline write failed:", error);
    });
    return;
  }
  await writePromise;
}
