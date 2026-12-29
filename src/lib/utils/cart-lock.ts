const CART_LOCK = "spree-cart";
const REGION_LOCK = "spree-region";

async function withLock<T>(
  name: string,
  mode: LockMode,
  request: () => Promise<T>,
): Promise<T> {
  return navigator.locks
    ? await navigator.locks.request(name, { mode }, request)
    : request();
}

/**
 * Runs a request that replaces this browser's cart on its own across tabs.
 * Two at once would leave the browser with the cart whose answer came last,
 * and a late answer about the old cart could overwrite the new one's cookies.
 */
export function whileReplacingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock(CART_LOCK, "exclusive", request);
}

/** Runs a request that uses this browser's cart, which waits only for a replacement. */
export function whileUsingCart<T>(request: () => Promise<T>): Promise<T> {
  return withLock(CART_LOCK, "shared", request);
}

/**
 * Runs a region switch on its own across tabs. It moves every cart and then
 * the region cookies; two at once could leave the carts in different regions.
 * A lock of its own, since the switch takes the cart lock inside it.
 */
export function whileSwitchingRegion<T>(request: () => Promise<T>): Promise<T> {
  return withLock(REGION_LOCK, "exclusive", request);
}
