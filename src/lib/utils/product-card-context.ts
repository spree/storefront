/**
 * What a product card hands the product page without putting it in the URL:
 * the variant the card showed and the category it was listed in. Product
 * links stay the canonical `/products/<slug>`.
 *
 * A card click leaves the context in `sessionStorage` for the next page. The
 * product page takes it once, when it is for that product and recent, and
 * moves it into its own history entry (`history.state`), so a refresh or a
 * back and forward to that entry shows the same variant while a later visit
 * to the same URL, from anywhere else, opens on the default one.
 */
export type ProductCardContext = {
  productId: string;
  variantId: string | null;
  categoryId: string | null;
};

const PENDING_KEY = "spree:product-card-context";
const HISTORY_KEY = "productCardContext";
/** A context older than this belongs to a navigation that never arrived. */
export const PENDING_CONTEXT_TTL_MS = 30_000;

type PendingContext = ProductCardContext & { savedAt: number };

function isContext(value: unknown): value is ProductCardContext {
  if (!value || typeof value !== "object") return false;
  const { productId, variantId, categoryId } = value as Record<string, unknown>;
  return (
    typeof productId === "string" &&
    (variantId === null || typeof variantId === "string") &&
    (categoryId === null || typeof categoryId === "string")
  );
}

function readPending(): PendingContext | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      !isContext(value) ||
      typeof (value as PendingContext).savedAt !== "number"
    ) {
      return null;
    }
    return value as PendingContext;
  } catch {
    // Storage can be off or full, and the value hand-edited.
    return null;
  }
}

function clearPending() {
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Nothing to clear when storage is off.
  }
}

function readHistoryContext(): ProductCardContext | null {
  const value: unknown = window.history.state?.[HISTORY_KEY];
  return isContext(value) ? value : null;
}

function writeHistoryContext(context: ProductCardContext) {
  // No URL: the entry keeps its address, and Next.js copies its own state
  // into the object (its patched replaceState).
  window.history.replaceState(
    { ...window.history.state, [HISTORY_KEY]: context },
    "",
  );
}

/**
 * Called on a card click, just before the product page opens. Going back or
 * forward before it does cancels that navigation, and the context with it.
 */
export function saveProductCardContext(context: ProductCardContext) {
  try {
    const pending: PendingContext = { ...context, savedAt: Date.now() };
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Without storage the page opens on its default variant.
    return;
  }
  window.addEventListener("popstate", clearPending, { once: true });
}

/**
 * The context for this product page, or null. A card click just made wins;
 * otherwise the context this history entry kept. A pending context is used
 * up by whichever product page opens next, so it never reaches a later visit.
 * Only ids the product has are kept: anything else reads as no context.
 */
export function takeProductCardContext({
  productId,
  variantIds,
  categoryIds,
  now = Date.now(),
}: {
  productId: string;
  variantIds: readonly string[];
  categoryIds: readonly string[];
  now?: number;
}): ProductCardContext | null {
  const pending = readPending();
  if (pending) clearPending();
  window.removeEventListener("popstate", clearPending);

  let context: ProductCardContext | null = null;
  if (
    pending &&
    pending.productId === productId &&
    now - pending.savedAt >= 0 &&
    now - pending.savedAt <= PENDING_CONTEXT_TTL_MS
  ) {
    context = {
      productId,
      variantId: pending.variantId,
      categoryId: pending.categoryId,
    };
  } else {
    const kept = readHistoryContext();
    if (kept?.productId === productId) context = kept;
  }
  if (!context) return null;

  const valid: ProductCardContext = {
    productId,
    variantId:
      context.variantId && variantIds.includes(context.variantId)
        ? context.variantId
        : null,
    categoryId:
      context.categoryId && categoryIds.includes(context.categoryId)
        ? context.categoryId
        : null,
  };
  if (!valid.variantId && !valid.categoryId) return null;
  writeHistoryContext(valid);
  return valid;
}

/**
 * Writes the page's context back to its history entry when it is not there:
 * the variant the shopper picks on the page, and after a router refresh (a
 * cart change, a sign-in), which replaces the entry's state with Next.js's
 * own and drops it.
 */
export function keepProductCardContext(context: ProductCardContext) {
  const kept = readHistoryContext();
  if (
    kept?.productId === context.productId &&
    kept.variantId === context.variantId &&
    kept.categoryId === context.categoryId
  ) {
    return;
  }
  writeHistoryContext(context);
}
