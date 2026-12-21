import type {
  Cart,
  CartAddressParams,
  CurrencyCode,
  CustomFieldDefinition,
  LocaleCode,
  Order,
  OrderGroup,
} from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { type CartResult, getCart } from "../cart";
import type { StorefrontContext, WithCartTokens } from "../context";
import {
  cartOptions,
  errorMessage,
  FORGET_CART,
  localeOptions,
} from "../internal/options";
import {
  cartBelongsToSurface,
  rememberUnrememberedCart,
} from "../internal/surface";
import {
  type CheckoutOrderFields,
  type CustomFieldEntry,
  isFillableField,
  toFieldValue,
} from "./order-fields";

/** A cart, a placed order or an order group: what a checkout id leads to. */
export type CheckoutPurchase = Order | OrderGroup;

/**
 * The order or order group a checkout id names, or null when the lookup
 * fails. Works for a guest (by the cart token) and a customer (by the JWT).
 */
async function findOrder(
  context: StorefrontContext,
  id: string,
): Promise<CheckoutPurchase | null> {
  try {
    return await context.client.orders.get(id, undefined, cartOptions(context));
  } catch (error) {
    context.rethrow?.(error);
    console.error(error);
    return null;
  }
}

/**
 * The cart a checkout page shows for `cartId`.
 *
 * The open cart itself, read by its id with the shopper's credentials, so the
 * page reads the same cart its writes go to, whichever cart the context
 * remembers. Otherwise the order it became, marked `current_step: "complete"`:
 * a Spree 6 order has no checkout step, and checkout sends a completed one to
 * the order-placed page instead of reopening it. Null when it is neither.
 */
export async function getCheckoutCart(
  context: StorefrontContext,
  cartId: string,
): Promise<WithCartTokens & { cart: Cart | null }> {
  const { cart } = await getCart(context, { cartId });
  // Only a cart on the context's own channel opens here: its actions and
  // cache tags are the context's surface, never another surface's cart.
  if (
    cart &&
    cart.id === cartId &&
    (await cartBelongsToSurface(context, cart, { strict: true }))
  ) {
    return { cart, tokens: await rememberUnrememberedCart(context, cart) };
  }

  const order = await findOrder(context, cartId);
  return {
    cart: order
      ? ({ ...order, current_step: "complete" } as unknown as Cart)
      : null,
    // An order was placed from the remembered cart: forget it. A failed read
    // forgets nothing.
    ...(order && context.cartId === cartId && { tokens: FORGET_CART }),
  };
}

/**
 * What the checkout behind `cartId` produced, for the order-placed page on a
 * refresh or any other load that doesn't come straight from completion.
 *
 * The cart id resolves the whole purchase, whether the checkout produced one
 * order or one per seller; a split one answers with the order group.
 *
 * When no order carries the cart id (a backend that predates that, after a
 * split), completion is posted again, which hands back the group: the API
 * replays an already-completed cart rather than completing it twice. It runs
 * only once the cart is known to be gone (a 404), so a checkout still in
 * progress is never placed by someone loading its confirmation URL. Null when
 * there is nothing completed to show.
 */
export async function getCompletedOrder(
  context: StorefrontContext,
  cartId: string,
): Promise<CheckoutPurchase | null> {
  const order = await findOrder(context, cartId);
  if (order) return order;

  try {
    const options = cartOptions(context);
    try {
      await context.client.carts.get(cartId, options);
      // Still an open cart: nothing was placed, and nothing here may place it.
      return null;
    } catch (error) {
      // Only a 404 proves the cart left the incomplete set. A network failure
      // or a 5xx says nothing about where checkout got to, and replaying on
      // that basis could complete a live cart.
      if (!(error instanceof SpreeError) || error.status !== 404) throw error;
    }

    return await context.client.carts.complete(cartId, options);
  } catch (error) {
    context.rethrow?.(error);
    console.error(error);
    return null;
  }
}

/** The contact email and addresses checkout writes to the cart. */
export interface CheckoutAddressParams {
  shipping_address?: CartAddressParams;
  billing_address?: CartAddressParams;
  shipping_address_id?: string;
  billing_address_id?: string;
  /** Bill to the shipping address. */
  use_shipping?: boolean;
  email?: string;
}

// Every checkout write names the cart the checkout page shows (`cartId`),
// never one resolved again from the context, so a write lands on the cart the
// shopper is looking at.

/** Sets the cart's email and addresses, new or picked from the address book. */
export async function updateAddresses(
  context: StorefrontContext,
  cartId: string,
  params: CheckoutAddressParams,
): Promise<CartResult> {
  const cart = await context.client.carts.update(
    cartId,
    params,
    cartOptions(context),
  );
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/** Sets the purchase order number; a blank one clears it. */
export async function updatePoNumber(
  context: StorefrontContext,
  cartId: string,
  poNumber: string,
): Promise<CartResult> {
  const cart = await context.client.carts.update(
    cartId,
    { po_number: poNumber.trim() || null },
    cartOptions(context),
  );
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/** Moves the cart to another currency and language, as a market switch does. */
export async function updateMarket(
  context: StorefrontContext,
  cartId: string,
  params: { currency: CurrencyCode; locale: LocaleCode },
): Promise<CartResult> {
  const cart = await context.client.carts.update(
    cartId,
    params,
    cartOptions(context),
  );
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/**
 * Chooses a delivery rate for one of the cart's fulfillments. The rates to
 * choose from come with the cart, on each of its `fulfillments`.
 */
export async function selectDeliveryRate(
  context: StorefrontContext,
  cartId: string,
  fulfillmentId: string,
  deliveryRateId: string,
): Promise<CartResult> {
  const cart = await context.client.carts.fulfillments.update(
    cartId,
    fulfillmentId,
    { selected_delivery_rate_id: deliveryRateId },
    cartOptions(context),
  );
  return { cart, tokens: await rememberUnrememberedCart(context, cart) };
}

/**
 * The order fields shoppers fill in at checkout, with what the cart holds for
 * them, read from the cart `cartId` names. Empty when the store asks for none;
 * `failed` when either read fails, so a required field is never hidden by an
 * error.
 */
export async function getOrderFields(
  context: StorefrontContext,
  cartId: string,
): Promise<CheckoutOrderFields> {
  try {
    const { client } = context;
    const all: CustomFieldDefinition[] = [];
    // Every page, so a required field past the first is still asked for.
    for (let page = 1; ; page++) {
      const response = await client.customFieldDefinitions.list(
        { resource_type_eq: "order", limit: 100, page },
        localeOptions(context),
      );
      all.push(...response.data);
      if (response.data.length === 0 || page >= (response.meta?.pages ?? 1))
        break;
    }
    const definitions = all.filter(isFillableField);

    if (definitions.length === 0) {
      return { definitions, values: {}, failed: false };
    }

    // The cart is read again only for a store that asks, since its values
    // come with it only on request. `carts.get` takes no `expand` in SDK
    // 6.1.1, so this read goes through `client.request`.
    // The values are read from the cart the page shows, never one resolved
    // again here, so they are that cart's own.
    const cart = await client.request<Pick<Cart, "custom_fields">>(
      "GET",
      `/carts/${cartId}`,
      { ...cartOptions(context), params: { expand: "custom_fields" } },
    );
    const saved = cart.custom_fields ?? [];

    const values: CheckoutOrderFields["values"] = {};
    for (const definition of definitions) {
      const field = saved.find((entry) => entry.key === definition.full_key);
      if (field)
        values[definition.full_key] = toFieldValue(definition, field.value);
    }

    return { definitions, values, failed: false };
  } catch (error) {
    context.rethrow?.(error);
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

/** What writing order field values came to. */
export type UpdateOrderFieldsResult = WithCartTokens &
  (
    | { success: true; cart: Cart }
    | {
        success: false;
        error: string;
        /** Each refused field's messages, by `full_key`. */
        fieldErrors: Record<string, string[]>;
        /** A key sent names no field shoppers can fill in any more: the store
         * changed its order fields since checkout read them. */
        fieldsChanged: boolean;
      }
  );

/**
 * Writes the shopper's order field values to the cart. A refused write names
 * every refused field at once, by `full_key`, so each message can sit next to
 * its input.
 */
export async function updateOrderFields(
  context: StorefrontContext,
  cartId: string,
  entries: CustomFieldEntry[],
): Promise<UpdateOrderFieldsResult> {
  try {
    const cart = await context.client.carts.update(
      cartId,
      { custom_fields: entries },
      cartOptions(context),
    );
    return {
      success: true,
      cart,
      tokens: await rememberUnrememberedCart(context, cart),
    };
  } catch (error) {
    return {
      success: false,
      error: errorMessage(error, "Failed to save order details"),
      ...customFieldErrors(error, entries),
    };
  }
}

const CUSTOM_FIELD_ERROR_PREFIX = "custom_fields.";
// A refusal the server can only place by the entry's position in the request,
// such as a key that names no field shoppers can fill in.
const CUSTOM_FIELD_INDEX_ERROR = /^custom_fields\[(\d+)\]\.(.+)$/;

function customFieldErrors(
  error: unknown,
  entries: CustomFieldEntry[],
): { fieldErrors: Record<string, string[]>; fieldsChanged: boolean } {
  const fieldErrors: Record<string, string[]> = {};
  let fieldsChanged = false;
  if (!(error instanceof SpreeError) || !error.details) {
    return { fieldErrors, fieldsChanged };
  }

  for (const [path, messages] of Object.entries(error.details)) {
    let key: string | undefined;
    if (path.startsWith(CUSTOM_FIELD_ERROR_PREFIX)) {
      key = path.slice(CUSTOM_FIELD_ERROR_PREFIX.length);
    } else {
      const match = CUSTOM_FIELD_INDEX_ERROR.exec(path);
      if (!match) continue;
      key = entries[Number(match[1])]?.key;
      if (match[2] === "key") fieldsChanged = true;
    }
    if (!key) continue;
    fieldErrors[key] = [
      ...(fieldErrors[key] ?? []),
      ...messages.map((message) =>
        typeof message === "string" ? message : message.message,
      ),
    ];
  }
  return { fieldErrors, fieldsChanged };
}

/**
 * What placing the order came to. `staleCart` says that what the storefront
 * holds of the cart is out of date and should be read again: true once the
 * API has answered about the completion, whichever way.
 */
export type CompleteOrderResult = WithCartTokens & { staleCart: boolean } & (
    | { success: true; order: CheckoutPurchase | null }
    | { success: false; error: string }
  );

/**
 * Places the order.
 *
 * A 403 means the cart was completed already (by a webhook handler, say), so
 * it counts as success. A 422 counts as success only when the order exists:
 * it is also how the API refuses a cart that cannot be placed (out of stock,
 * undeliverable), and that refusal must reach the shopper. Either way the
 * order is looked up, so the caller has it for the order-placed page.
 *
 * A cart that reached several sellers splits at completion, and the API
 * answers with the order group. It comes back as it is: the group is what the
 * shopper bought.
 */
export async function completeOrder(
  context: StorefrontContext,
  cartId: string,
): Promise<CompleteOrderResult> {
  try {
    const order = await context.client.carts.complete(
      cartId,
      cartOptions(context),
    );
    return { success: true, order, staleCart: true };
  } catch (error: unknown) {
    if (error && typeof error === "object" && "status" in error) {
      const status = (error as { status: number }).status;
      if (status === 403 || status === 422) {
        const completedOrder = await getCompletedOrder(context, cartId).catch(
          () => null,
        );
        if (status === 422 && !completedOrder) {
          return {
            success: false,
            error: errorMessage(error, "Failed to complete order"),
            staleCart: true,
          };
        }
        return { success: true, order: completedOrder, staleCart: true };
      }
    }
    return {
      success: false,
      error: errorMessage(error, "Failed to complete order"),
      staleCart: false,
    };
  }
}
