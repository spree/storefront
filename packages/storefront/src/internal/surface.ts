import type { Cart } from "@spree/sdk";
import type { CartTokenChange, StorefrontContext } from "../context";
import { rememberCart } from "./options";

/**
 * Whether a cart belongs to the context's sales channel. A cart carries the
 * channel it was created on (`channel_id`), and each surface only shows its
 * own channel's cart; `carts.get` itself is deliberately cross-channel, so
 * without this a remembered id holding another surface's cart would bring
 * that cart back.
 *
 * True when the cart's channel is unknown. When the channel lookup fails it is
 * true too, so this never hides a legitimate cart, unless `strict` asks for a
 * confirmed match, as opening a cart at checkout does.
 */
export async function cartBelongsToSurface(
  context: StorefrontContext,
  cart: Cart,
  { strict = false }: { strict?: boolean } = {},
): Promise<boolean> {
  if (!cart.channel_id) return true;

  try {
    const channel = await context.client.channel.get();
    return channel.id === cart.channel_id;
  } catch (error) {
    context.rethrow?.(error);
    return !strict;
  }
}

/**
 * Asks to remember a cart a signed-in shopper reached by its id when the
 * context remembers none, so the browser keeps the cart (and its guest token)
 * as it did when such a cart was adopted. Only a cart confirmed on the
 * context's own channel is remembered.
 */
export async function rememberUnrememberedCart(
  context: StorefrontContext,
  cart: Cart | null,
): Promise<CartTokenChange | undefined> {
  if (!cart || context.cartId || !context.token) return undefined;
  if (!(await cartBelongsToSurface(context, cart, { strict: true }))) {
    return undefined;
  }
  return rememberCart(cart);
}
