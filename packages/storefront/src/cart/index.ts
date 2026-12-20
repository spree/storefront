import type {
  Cart,
  CreateCartParams,
  GiftCardRecipientParams,
} from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import {
  attachCartTokens,
  type CartTokenChange,
  latestCartTokens,
  type StorefrontContext,
  type WithCartTokens,
  withCartTokens,
} from "../context";
import {
  cartAuth,
  cartOptions,
  errorMessage,
  FORGET_CART,
  localeOptions,
  rememberCart,
} from "../internal/options";

/** A cart, and how the remembered cart changed on the way to it. */
export interface CartResult extends WithCartTokens {
  cart: Cart;
}

/**
 * Whether a cart belongs to the context's sales channel. A cart carries the
 * channel it was created on (`channel_id`), and each surface only shows its
 * own channel's cart; `carts.get` itself is deliberately cross-channel, so
 * without this a remembered id holding another surface's cart would bring
 * that cart back.
 *
 * True when the cart's channel is unknown or the lookup fails: only a
 * confirmed mismatch rejects, so this never hides a legitimate cart.
 */
async function cartBelongsToSurface(
  context: StorefrontContext,
  cart: Cart,
): Promise<boolean> {
  if (!cart.channel_id) return true;

  try {
    const channel = await context.client.channel.get();
    return channel.id === cart.channel_id;
  } catch (error) {
    context.rethrow?.(error);
    return true;
  }
}

/**
 * The shopper's current cart on the context's surface, or null when there is
 * none.
 *
 * Reads the remembered cart; a signed-in customer without one gets their most
 * recent cart on the channel, which the result asks to remember. A remembered
 * cart that is gone (completed, say) or belongs to another channel comes back
 * null with a request to forget it.
 *
 * `cartId` reads that cart instead, as the checkout does: by id, across
 * channels, and never asking to forget anything.
 */
export async function getCart(
  context: StorefrontContext,
  options: { cartId?: string } = {},
): Promise<WithCartTokens & { cart: Cart | null }> {
  const explicitCartId = options.cartId;
  const cartId = explicitCartId ?? context.cartId;
  const { token } = context;

  if (!cartId && !token) return { cart: null };

  try {
    if (cartId) {
      const cart = await context.client.carts.get(cartId, cartAuth(context));

      if (!explicitCartId && !(await cartBelongsToSurface(context, cart))) {
        return { cart: null, tokens: FORGET_CART };
      }

      return { cart };
    }

    // A signed-in customer without a remembered cart: their most recent one.
    // `carts.list` is channel-scoped, so it only returns this surface's carts;
    // the channel is still checked before the cart is adopted.
    if (token) {
      const response = await context.client.carts.list({ token });
      if (response.data.length > 0) {
        const cart = response.data[0];
        if (!(await cartBelongsToSurface(context, cart))) return { cart: null };
        return { cart, tokens: rememberCart(cart) };
      }
    }

    return { cart: null };
  } catch (error) {
    context.rethrow?.(error);
    // The cart is gone (an order was placed from it, say): forget it.
    return explicitCartId
      ? { cart: null }
      : { cart: null, tokens: FORGET_CART };
  }
}

/**
 * Creates a cart on the context's surface, in the shopper's market, and asks
 * to remember it. A wholesale context's client creates it on the wholesale
 * channel, so the order is attributed there and follows its rules.
 */
export async function createCart(
  context: StorefrontContext,
  params?: CreateCartParams,
): Promise<CartResult> {
  const cartParams =
    params && Object.keys(params).length > 0 ? params : undefined;
  const cart = await context.client.carts.create(cartParams, {
    ...localeOptions(context),
    ...(context.token ? { token: context.token } : undefined),
  });

  return { cart, tokens: rememberCart(cart) };
}

/**
 * The shopper's current cart, or a new one when there is none. `created` says
 * which.
 */
export async function getOrCreateCart(
  context: StorefrontContext,
  params?: CreateCartParams,
): Promise<CartResult & { created: boolean }> {
  const existing = await getCart(context);
  if (existing.cart) {
    return { cart: existing.cart, tokens: existing.tokens, created: false };
  }

  const created = await createCart(context, params);
  return {
    cart: created.cart,
    tokens: latestCartTokens(existing.tokens, created.tokens),
    created: true,
  };
}

/**
 * The id of the cart a cart change goes to. A signed-in customer without a
 * remembered cart gets their most recent one on the channel, which the result
 * asks to remember.
 *
 * @throws Error "No cart found" when there is no cart to change.
 */
export async function requireCartId(
  context: StorefrontContext,
): Promise<WithCartTokens & { cartId: string }> {
  if (context.cartId) return { cartId: context.cartId };

  // `carts.list` is channel-scoped, so it only returns this surface's carts.
  if (context.token) {
    const response = await context.client.carts.list({ token: context.token });
    if (response.data.length > 0) {
      const cart = response.data[0];
      return { cartId: cart.id, tokens: rememberCart(cart) };
    }
  }

  throw new Error("No cart found");
}

/**
 * Runs a cart write, and on failure attaches the token change made on the way
 * (a cart created or adopted for it) to the error, so the caller still
 * remembers that cart (`cartTokensOf`).
 */
async function keepingCartTokens<T>(
  tokens: CartTokenChange | undefined,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    throw attachCartTokens(error, tokens);
  }
}

/**
 * Adds a variant to the shopper's cart, creating the cart first when there is
 * none. A gift card variant takes its recipient.
 */
export async function addItem(
  context: StorefrontContext,
  variantId: string,
  quantity: number,
  recipient?: GiftCardRecipientParams,
): Promise<CartResult> {
  const { cart, tokens } = await getOrCreateCart(context);
  const current = withCartTokens(context, tokens);

  // The cart may be new even though the item is refused.
  const updated = await keepingCartTokens(tokens, () =>
    context.client.carts.items.create(
      cart.id,
      { variant_id: variantId, quantity, recipient },
      cartAuth(current),
    ),
  );
  return { cart: updated, tokens };
}

/** Sets a line item's quantity. */
export async function updateItem(
  context: StorefrontContext,
  lineItemId: string,
  quantity: number,
): Promise<CartResult> {
  const { cartId, tokens } = await requireCartId(context);
  const cart = await keepingCartTokens(tokens, () =>
    context.client.carts.items.update(
      cartId,
      lineItemId,
      { quantity },
      cartOptions(withCartTokens(context, tokens)),
    ),
  );
  return { cart, tokens };
}

/** Removes a line item. */
export async function removeItem(
  context: StorefrontContext,
  lineItemId: string,
): Promise<CartResult> {
  const { cartId, tokens } = await requireCartId(context);
  const cart = await keepingCartTokens(tokens, () =>
    context.client.carts.items.delete(
      cartId,
      lineItemId,
      cartOptions(withCartTokens(context, tokens)),
    ),
  );
  return { cart, tokens };
}

/**
 * Attaches the remembered guest cart to the signed-in customer. Does nothing
 * without both a cart and a customer. A cart the API will not attach (it may
 * already belong to another customer) is forgotten.
 *
 * `attempted` is true when there was a cart to attach, whatever came of it.
 */
export async function associateCart(
  context: StorefrontContext,
): Promise<WithCartTokens & { attempted: boolean }> {
  if (!context.cartId || !context.token) return { attempted: false };

  try {
    await context.client.carts.associate(context.cartId, cartAuth(context));
    return { attempted: true };
  } catch {
    return { attempted: true, tokens: FORGET_CART };
  }
}

/** What applying a code came to. */
export type ApplyCodeResult = WithCartTokens &
  (
    | { success: true; cart: Cart; type: "discount" | "gift_card" }
    | { success: false; error: string }
  );

const INVALID_CODE = "The entered code is not valid";

/**
 * Applies a code the shopper typed: a discount code first, as the more common
 * kind, then a gift card. One input takes both, and the API decides which it
 * is.
 *
 * Only a discount code the API does not know (422 or 404) falls through to
 * the gift card; any other failure is reported as it came. When the gift card
 * is unknown too, the discount code's message is the one reported.
 *
 * @throws Error "No cart found" when there is no cart to apply it to.
 */
export async function applyCode(
  context: StorefrontContext,
  code: string,
): Promise<ApplyCodeResult> {
  const { cartId, tokens } = await requireCartId(context);
  const options = cartOptions(withCartTokens(context, tokens));
  const { client } = context;

  try {
    const cart = await client.carts.discountCodes.apply(cartId, code, options);
    return { success: true, cart, type: "discount", tokens };
  } catch (discountError) {
    const isNotFound =
      discountError instanceof SpreeError &&
      (discountError.status === 422 || discountError.status === 404);

    if (!isNotFound) {
      return {
        success: false,
        error: errorMessage(discountError, INVALID_CODE),
        tokens,
      };
    }

    try {
      const cart = await client.carts.giftCards.apply(cartId, code, options);
      return { success: true, cart, type: "gift_card", tokens };
    } catch (giftCardError) {
      // A specific refusal (expired, already redeemed) is the gift card's to
      // report; when it is merely unknown too, the discount code's message is
      // the likelier one to help.
      const isGiftCardNotFound =
        giftCardError instanceof SpreeError &&
        (giftCardError.code === "gift_card_not_found" ||
          giftCardError.code === "record_not_found");

      return {
        success: false,
        error: errorMessage(
          isGiftCardNotFound ? discountError : giftCardError,
          INVALID_CODE,
        ),
        tokens,
      };
    }
  }
}

/** Removes a discount code from the cart. */
export async function removeDiscountCode(
  context: StorefrontContext,
  code: string,
): Promise<CartResult> {
  const { cartId, tokens } = await requireCartId(context);
  const cart = await keepingCartTokens(tokens, () =>
    context.client.carts.discountCodes.remove(
      cartId,
      code,
      cartOptions(withCartTokens(context, tokens)),
    ),
  );
  return { cart, tokens };
}

/** Removes a gift card from the cart. */
export async function removeGiftCard(
  context: StorefrontContext,
  giftCardId: string,
): Promise<CartResult> {
  const { cartId, tokens } = await requireCartId(context);
  const cart = await keepingCartTokens(tokens, () =>
    context.client.carts.giftCards.remove(
      cartId,
      giftCardId,
      cartOptions(withCartTokens(context, tokens)),
    ),
  );
  return { cart, tokens };
}

export type { CartTokenChange };
