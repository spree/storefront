import { requireCartId } from "../cart";
import {
  attachCartTokens,
  type CartTokenChange,
  type StorefrontContext,
  withCartTokens,
} from "../context";

/**
 * Runs a write on the context's cart, adopting a signed-in customer's latest
 * cart when none is remembered. The write gets a context carrying the
 * adopted cart's token, and a failed write's error carries the adoption
 * (`cartTokensOf`), so the caller still remembers that cart.
 */
export async function writeToCart<T>(
  context: StorefrontContext,
  write: (cartId: string, current: StorefrontContext) => Promise<T>,
): Promise<{ value: T; tokens?: CartTokenChange }> {
  const { cartId, tokens } = await requireCartId(context);
  try {
    return {
      value: await write(cartId, withCartTokens(context, tokens)),
      tokens,
    };
  } catch (error) {
    throw attachCartTokens(error, tokens);
  }
}
