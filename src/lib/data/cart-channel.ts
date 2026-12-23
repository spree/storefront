import type { Cart } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getClientForSurface, type Surface } from "@/lib/spree";

/**
 * Whether a cart belongs to the given surface's sales channel. Cross-surface
 * isolation guard: a cart carries the channel it was created on (`channel_id`),
 * and each surface only shows its own channel's cart. Prevents a cart-id cookie
 * that was poisoned with another surface's cart from resurrecting
 * that cart via the intentionally cross-channel `carts.get` endpoint.
 *
 * Returns true when the cart's channel is unknown (null) or matches — i.e. only
 * a *confirmed* mismatch rejects, so this never hides a legitimate cart.
 */
export async function cartBelongsToSurface(
  cart: Cart,
  surface: Surface,
): Promise<boolean> {
  if (!cart.channel_id) return true; // channel unknown — can't reject

  try {
    const channel = await getClientForSurface(surface).channel.get();
    return channel.id === cart.channel_id;
  } catch (error) {
    unstable_rethrow(error);
    // Channel lookup failed (transient) — don't reject on an unknown.
    return true;
  }
}
