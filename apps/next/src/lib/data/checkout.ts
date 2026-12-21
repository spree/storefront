"use server";

import type {
  Cart,
  CurrencyCode,
  LocaleCode,
  Order,
  OrderGroup,
} from "@spree/sdk";
import type { CartResult } from "@spree/storefront/cart";
import * as storefrontCart from "@spree/storefront/cart";
import type {
  CheckoutAddressParams,
  CheckoutOrderFields,
  CustomFieldEntry,
  UpdateOrderFieldsResult,
} from "@spree/storefront/checkout";
import * as checkout from "@spree/storefront/checkout";
import type { StorefrontContext } from "@spree/storefront/context";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  cacheTagSuffix,
  getCartId,
  getStorefrontContext,
  isWholesaleEnabled,
  type Surface,
  settleCartCall,
  type WithoutCartTokens,
} from "@/lib/spree";
import { getCart } from "./cart";
import { actionResult } from "./utils";
import { getWholesaleChannel } from "./wholesale";

/**
 * Determine which surface a checkout belongs to by matching its cart id against
 * the per-surface cart-id cookie. Cheap and correct for in-session actions,
 * where the cookie is always present. For the offsite-payment return path — where
 * the cookie may be gone — use {@link resolveSurfaceForCartVerified} instead.
 * Defaults to DTC when it matches neither.
 */
export async function resolveSurfaceForCart(cartId: string): Promise<Surface> {
  if (!isWholesaleEnabled()) return "dtc";
  const wholesaleCartId = await getCartId("wholesale");
  return wholesaleCartId === cartId ? "wholesale" : "dtc";
}

/**
 * Result of the verified surface resolution. `"unverified"` is distinct from
 * `"dtc"` on purpose: it means the wholesale check couldn't run to completion
 * (transient fetch/channel failure), so the surface is *unknown*, not confirmed
 * DTC. Callers on the offsite-payment path must fail closed on `"unverified"`
 * rather than routing a possibly-wholesale checkout through the DTC client.
 */
export type VerifiedSurface = Surface | "unverified";

/**
 * Like {@link resolveSurfaceForCart}, but confirms an ambiguous cart against its
 * own `channel_id` rather than trusting the cookie. Used on the offsite-payment
 * return, where the wholesale cart cookie can be dropped during the redirect and
 * a cookie-only check would route a wholesale checkout through the DTC client.
 * The extra fetch only runs when wholesale is enabled and the cookie didn't
 * already resolve the cart.
 *
 * Returns `"unverified"` when the wholesale lookup fails so the caller can fail
 * closed — a transient failure must not be mistaken for a confirmed DTC cart.
 */
export async function resolveSurfaceForCartVerified(
  cartId: string,
): Promise<VerifiedSurface> {
  if (!isWholesaleEnabled()) return "dtc";

  const wholesaleCartId = await getCartId("wholesale");
  if (wholesaleCartId === cartId) return "wholesale";

  // Cookie says DTC or is absent — verify against the cart's channel. Only a
  // *positive* signal decides the surface: a fetched cart whose channel matches
  // wholesale → "wholesale"; a fetched cart whose channel differs → confirmed
  // "dtc". Anything else (fetch threw, cart null, channel null) is "unverified"
  // so the caller fails closed instead of defaulting to DTC.
  try {
    // Read with the storefront's credentials: a DTC guest's cart token lives
    // there, and a wholesale cart is always a signed-in customer's, whose JWT
    // the storefront context carries too. The read is by id, across channels.
    const [cart, channel] = await Promise.all([
      getCart(cartId, "dtc"),
      getWholesaleChannel(),
    ]);
    if (!cart || !channel) return "unverified";
    if (cart.channel_id == null) return "unverified";
    return cart.channel_id === channel.id ? "wholesale" : "dtc";
  } catch (error) {
    unstable_rethrow(error);
    return "unverified";
  }
}

/** Checkout cache tag, segmented per surface. */
function checkoutTag(surface: Surface): string {
  return `checkout${cacheTagSuffix(surface)}`;
}

function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

/**
 * The surface a checkout write to `cartId` runs on, confirmed against the
 * cart's own channel when the cookie doesn't already name it: a wholesale
 * checkout whose cookie was lost or replaced still writes through the
 * wholesale client and invalidates the wholesale tags. When the channel can't
 * be confirmed it is the cookie's surface, as before, so a passing failure
 * never blocks a checkout (or an order after its payment) that the cookie
 * still routes.
 */
export async function resolveSurfaceForCheckoutWrite(
  cartId: string,
): Promise<Surface> {
  const surface = await resolveSurfaceForCartVerified(cartId);
  return surface === "unverified" ? resolveSurfaceForCart(cartId) : surface;
}

/**
 * The cart the checkout page shows for `cartId`, or the order it became,
 * marked complete so the page moves on to the order-placed page. Also runs in
 * Server Components, so cookie changes are best-effort.
 */
export async function getCheckoutOrder(cartId: string): Promise<Cart | null> {
  const surface = await resolveSurfaceForCart(cartId);
  const context = await getStorefrontContext(surface);
  const { cart } = await settleCartCall(
    surface,
    checkout.getCheckoutCart(context, cartId),
    { bestEffort: true },
  );
  return cart;
}

/**
 * What the checkout behind `cartId` produced — used by the order-placed page,
 * on a refresh or any other load that doesn't come straight from completion.
 */
export async function getCompletedOrder(
  cartId: string,
  knownSurface?: Surface,
): Promise<Order | OrderGroup | null> {
  const surface = knownSurface ?? (await resolveSurfaceForCart(cartId));
  const context = await getStorefrontContext(surface);
  return checkout.getCompletedOrder(context, cartId);
}

/**
 * Runs a checkout write on the surface `cartId` belongs to: writes the cart
 * token change it returns and invalidates the surface's checkout.
 */
async function checkoutWrite(
  cartId: string,
  write: (context: StorefrontContext) => Promise<CartResult>,
): Promise<{ cart: Cart }> {
  const surface = await resolveSurfaceForCheckoutWrite(cartId);
  const context = await getStorefrontContext(surface);
  const result = await settleCartCall(surface, write(context));
  updateTag(checkoutTag(surface));
  return { cart: result.cart };
}

export async function updateOrderAddresses(
  cartId: string,
  addresses: CheckoutAddressParams,
) {
  return actionResult(
    () =>
      checkoutWrite(cartId, (context) =>
        checkout.updateAddresses(context, cartId, addresses),
      ),
    "Failed to update addresses",
  );
}

export async function updateCartPoNumber(cartId: string, poNumber: string) {
  return actionResult(
    () =>
      checkoutWrite(cartId, (context) =>
        checkout.updatePoNumber(context, cartId, poNumber),
      ),
    "Failed to save the purchase order number",
  );
}

/**
 * The order fields shoppers fill in at checkout, with what the cart holds for
 * them. Empty when the store asks for none; marked `failed` when either read
 * fails, so a required field is never hidden by an error.
 */
export async function getCheckoutOrderFields(
  cartId: string,
): Promise<CheckoutOrderFields> {
  try {
    const surface = await resolveSurfaceForCart(cartId);
    const context = await getStorefrontContext(surface);
    return await checkout.getOrderFields(context, cartId);
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

export type UpdateCartCustomFieldsResult =
  WithoutCartTokens<UpdateOrderFieldsResult>;

/**
 * Writes the shopper's order field values to the cart. A refused write names
 * every refused field at once, keyed by `full_key`, so each message can sit
 * next to its input.
 */
export async function updateCartCustomFields(
  cartId: string,
  entries: CustomFieldEntry[],
): Promise<UpdateCartCustomFieldsResult> {
  try {
    const surface = await resolveSurfaceForCheckoutWrite(cartId);
    const context = await getStorefrontContext(surface);
    const result = await settleCartCall(
      surface,
      checkout.updateOrderFields(context, cartId, entries),
    );
    if (result.success) updateTag(checkoutTag(surface));
    return result;
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to save order details",
      fieldErrors: {},
      fieldsChanged: false,
    };
  }
}

export async function updateCartMarket(
  cartId: string,
  params: { currency: CurrencyCode; locale: LocaleCode },
) {
  return actionResult(
    () =>
      checkoutWrite(cartId, (context) =>
        checkout.updateMarket(context, cartId, params),
      ),
    "Failed to update order market",
  );
}

export async function selectDeliveryRate(
  cartId: string,
  fulfillmentId: string,
  deliveryRateId: string,
) {
  return actionResult(
    () =>
      checkoutWrite(cartId, (context) =>
        checkout.selectDeliveryRate(
          context,
          cartId,
          fulfillmentId,
          deliveryRateId,
        ),
      ),
    "Failed to select delivery rate",
  );
}

/**
 * Apply a code to the cart — tries discount code first, then gift card.
 * Single input field on checkout, backend determines the type.
 */
export async function applyCode(cartId: string, code: string) {
  const surface = await resolveSurfaceForCheckoutWrite(cartId);
  const context = await getStorefrontContext(surface);
  const result = await settleCartCall(
    surface,
    storefrontCart.applyCode(context, code, { cartId }),
  );
  if (result.success) {
    updateTag(checkoutTag(surface));
    updateTag(cartTag(surface));
  }
  return result;
}

export async function removeDiscountCode(cartId: string, code: string) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCheckoutWrite(cartId);
    const context = await getStorefrontContext(surface);
    const result = await settleCartCall(
      surface,
      storefrontCart.removeDiscountCode(context, code, { cartId }),
    );
    updateTag(checkoutTag(surface));
    updateTag(cartTag(surface));
    return { cart: result.cart };
  }, "Failed to remove discount code");
}

export async function removeGiftCard(cartId: string, giftCardId: string) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCheckoutWrite(cartId);
    const context = await getStorefrontContext(surface);
    const result = await settleCartCall(
      surface,
      storefrontCart.removeGiftCard(context, giftCardId, { cartId }),
    );
    updateTag(checkoutTag(surface));
    updateTag(cartTag(surface));
    return { cart: result.cart };
  }, "Failed to remove gift card");
}
