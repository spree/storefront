"use server";

import type {
  Cart,
  CartAddressParams,
  CurrencyCode,
  LocaleCode,
  Order,
  OrderGroup,
} from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { CheckoutOrderFields } from "@/lib/checkout";
import type { CustomFieldEntry } from "@/lib/custom-fields";
import {
  getCartOptions,
  getClient,
  getLocaleOptions,
  requireCartId,
} from "@/lib/spree";
import { PURCHASE_EXPAND } from "@/lib/utils/purchase";
import { getCart } from "./cart";
import { requestCartCompletion } from "./complete-cart";
import { getOrder } from "./orders";
import {
  customFieldErrors,
  listFillableFields,
  savedFieldValues,
} from "./shopper-fields";
import { actionResult, withFallback } from "./utils";

export async function getCheckoutOrder(cartId: string): Promise<Cart | null> {
  // Try active cart first (order may still be in checkout)
  const cart = await getCart();
  if (cart && cart.id === cartId) return cart;

  // Cart completed — fetch the order it became. A Spree 6 order has no
  // checkout step, so mark it complete: callers ask `isCheckoutComplete` to send
  // the buyer to the order-placed page instead of reopening checkout.
  return withFallback(async () => {
    const order = await getOrder(cartId);
    return order
      ? ({ ...order, current_step: "complete" } as unknown as Cart)
      : null;
  }, null);
}

/**
 * What the checkout behind `cartId` produced — used by the order-placed page,
 * on a refresh or any other load that doesn't come straight from completion.
 *
 * The cart id resolves the whole purchase on a current backend, whether the
 * checkout produced one order or one per seller — a split one answers with the
 * order group, since that is what owns the cart once the split moves it there.
 *
 * The replay below is the fallback for a backend predating that: there, no
 * order carries the cart id after a split and the lookup 404s, so re-posting
 * completion is what hands the group back — the workflow replays an
 * already-completed cart rather than completing it again. It only runs once
 * the cart is known to be gone from the incomplete set, so a checkout still in
 * progress is never completed by someone loading the confirmation URL for it.
 *
 * Reads the cart itself rather than through getCart(), which answers null for
 * any failure: only a 404 may lead to the replay.
 */
export async function getCompletedOrder(
  cartId: string,
): Promise<Order | OrderGroup | null> {
  const order = await getOrder(cartId, { expand: PURCHASE_EXPAND });
  if (order) return order;

  return withFallback(async () => {
    const options = await getCartOptions(cartId);
    const client = getClient();

    try {
      await client.carts.get(cartId, options);
      // Still an open cart — this checkout has not been placed, so there is
      // nothing completed to show and nothing here may place it.
      return null;
    } catch (error) {
      // Only a 404 proves the cart left the incomplete set. Anything else —
      // a network failure, a 5xx — says nothing about where the checkout got
      // to, and a replay on that basis could complete a live cart.
      if (!(error instanceof SpreeError) || error.status !== 404) throw error;
    }

    return requestCartCompletion(client, cartId, options);
  }, null);
}

export async function updateOrderAddresses(
  cartId: string,
  addresses: {
    shipping_address?: CartAddressParams;
    billing_address?: CartAddressParams;
    shipping_address_id?: string;
    billing_address_id?: string;
    use_shipping?: boolean;
    email?: string;
  },
) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.update(id, addresses, options);
    updateTag("checkout");
    return { cart };
  }, "Failed to update addresses");
}

export async function updateCartPoNumber(cartId: string, poNumber: string) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.update(
      id,
      { po_number: poNumber.trim() || null },
      options,
    );
    updateTag("checkout");
    return { cart };
  }, "Failed to save the purchase order number");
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
    const client = getClient();
    const definitions = await listFillableFields(
      client,
      "order",
      await getLocaleOptions(),
    );

    if (definitions.length === 0) {
      return { definitions, values: {}, failed: false };
    }

    // The cart is read again only for a store that asks, since its values
    // come with it only on request. `carts.get` takes no `expand` in SDK
    // 6.1.1, so this read goes through `client.request`.
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await client.request<Pick<Cart, "custom_fields">>(
      "GET",
      `/carts/${id}`,
      { ...options, params: { expand: "custom_fields" } },
    );
    return {
      definitions,
      values: savedFieldValues(definitions, cart.custom_fields),
      failed: false,
    };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

export type UpdateCartCustomFieldsResult =
  | { success: true; cart: Cart }
  | {
      success: false;
      error: string;
      fieldErrors: Record<string, string[]>;
      /** A key sent names no field shoppers can fill in any more: the store
       * changed its order fields since checkout read them. */
      fieldsChanged: boolean;
    };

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
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.update(
      id,
      { custom_fields: entries },
      options,
    );
    updateTag("checkout");
    return { success: true, cart };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to save order details",
      ...customFieldErrors(error, entries),
    };
  }
}

export async function updateCartMarket(
  cartId: string,
  params: { currency: CurrencyCode; locale: LocaleCode },
) {
  return actionResult(async () => {
    const options = await getCartOptions();
    // The region applies to the whole browser, so to the cart it holds now,
    // which another tab may have changed since this page read it.
    const id = await requireCartId();
    const cart = await getClient().carts.update(id, params, options);
    updateTag("checkout");
    return { cart };
  }, "Failed to update order market");
}

export async function selectDeliveryRate(
  cartId: string,
  fulfillmentId: string,
  deliveryRateId: string,
) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.fulfillments.update(
      id,
      fulfillmentId,
      { selected_delivery_rate_id: deliveryRateId },
      options,
    );
    updateTag("checkout");
    return { cart };
  }, "Failed to select delivery rate");
}

/**
 * Apply a code to the cart — tries discount code first, then gift card.
 * Single input field on checkout, backend determines the type.
 */
export async function applyCode(cartId: string, code: string) {
  let options: Awaited<ReturnType<typeof getCartOptions>>;
  let id: string;
  try {
    options = await getCartOptions();
    id = await requireCartId(cartId);
  } catch (error) {
    return { success: false, error: errorMessage(error) } as const;
  }
  const client = getClient();

  // Try discount code first (more common)
  try {
    const cart = await client.carts.discountCodes.apply(id, code, options);
    updateTag("checkout");
    updateTag("cart");
    return { success: true, cart, type: "discount" as const };
  } catch (discountError) {
    // Only fall back to gift card if the discount code was not found (422/404).
    // Network errors, 500s, etc. should surface the backend message directly.
    const isNotFound =
      discountError instanceof SpreeError &&
      (discountError.status === 422 || discountError.status === 404);

    if (!isNotFound) {
      return { success: false, error: errorMessage(discountError) } as const;
    }

    // Discount code not found — try gift card
    try {
      const cart = await client.carts.giftCards.apply(id, code, options);
      updateTag("checkout");
      updateTag("cart");
      return { success: true, cart, type: "gift_card" as const };
    } catch (giftCardError) {
      // Gift card also failed. If it's a specific error (expired, redeemed, etc.)
      // show the backend message. If both are just "not found", show the
      // discount error (the more common scenario).
      const isGiftCardNotFound =
        giftCardError instanceof SpreeError &&
        (giftCardError.code === "gift_card_not_found" ||
          giftCardError.code === "record_not_found");

      return {
        success: false,
        error: isGiftCardNotFound
          ? errorMessage(discountError)
          : errorMessage(giftCardError),
      } as const;
    }
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "The entered code is not valid";
}

export async function removeDiscountCode(cartId: string, code: string) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.discountCodes.remove(
      id,
      code,
      options,
    );
    updateTag("checkout");
    updateTag("cart");
    return { cart };
  }, "Failed to remove discount code");
}

export async function removeGiftCard(cartId: string, giftCardId: string) {
  return actionResult(async () => {
    const options = await getCartOptions();
    const id = await requireCartId(cartId);
    const cart = await getClient().carts.giftCards.remove(
      id,
      giftCardId,
      options,
    );
    updateTag("checkout");
    updateTag("cart");
    return { cart };
  }, "Failed to remove gift card");
}
