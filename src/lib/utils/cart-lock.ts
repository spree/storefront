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
 * Runs a request that replaces this browser's cart on its own across tabs.
 * Two at once would leave the browser with the cart whose answer came last,
 * and a read of the old cart could clear the new one's cookies.
 */
export function whileReplacingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock("exclusive", request);
}

/** Runs a read of this browser's cart, which waits only for a replacement. */
export function whileReadingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock("shared", request);
}
