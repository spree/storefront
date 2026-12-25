const CART_LOCK = "spree-cart";

async function withLock<T>(
  mode: LockMode,
  request: () => Promise<T>,
): Promise<T> {
  return navigator.locks
    ? await navigator.locks.request(CART_LOCK, { mode }, request)
    : request();
}

/**
 * Runs a request that replaces this browser's cart or session on its own
 * across tabs.
 * Two at once would leave the browser with the cart whose answer came last,
 * and a late answer about the old cart could overwrite the new one's cookies.
 */
export function whileReplacingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock("exclusive", request);
}

/**
 * Runs a request that uses this browser's cart or renews its session, which
 * waits only for a replacement.
 */
export function whileUsingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock("shared", request);
}
