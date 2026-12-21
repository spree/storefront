import type { Cart } from "@spree/sdk";
import type { StorefrontContext } from "../context";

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
export async function cartBelongsToSurface(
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
