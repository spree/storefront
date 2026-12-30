"use server";

import { type Cart, SpreeError } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { type BuyingChoices, buyingChoices } from "@/lib/companies";
import {
  cacheTagSuffix,
  getAccessToken,
  getCartOptions,
  getClientForSurface,
  requireCartId,
  withAuthRefresh,
} from "@/lib/spree";
import { getCart } from "./cart";
import { resolveSurfaceForCart } from "./checkout";
import { getCompanyMemberships, getCompanyStanding } from "./companies";
import { getCartQuantityRules, type QuantityRules } from "./quantity-rules";

/**
 * Who the signed-in customer may buy for, or null for a guest and when it
 * could not be read. A customer in no company costs one request.
 *
 * @param cartId a cart open in checkout, which can be a wholesale one. The
 *   storefront's own cart needs none.
 */
export async function getBuyingChoices(
  cartId?: string,
): Promise<BuyingChoices | null> {
  if (!(await getAccessToken())) return null;
  const own = await getCompanyMemberships();
  if (!own.success) return null;
  if (own.data.length === 0) {
    return buyingChoices(
      { companies: [], memberships: [] },
      { companyRequired: false },
    );
  }

  const surface = cartId ? await resolveSurfaceForCart(cartId) : "dtc";
  try {
    const [standing, channel] = await Promise.all([
      getCompanyStanding(),
      getClientForSurface(surface).channel.get(),
    ]);
    if (!standing.success) return null;
    return buyingChoices(standing.data, {
      companyRequired: channel.storefront_access === "company_required",
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

export type CartCompanyResult =
  | { success: true; cart: Cart; quantityRules: QuantityRules }
  | {
      success: false;
      /** The customer can't buy for that company, or no longer can. */
      unavailable: boolean;
      error: string;
    };

/**
 * Names the company a cart is for, or with null makes it the customer's own
 * purchase. The purchase order number goes with the company that issued it, so
 * the next one doesn't get an order under someone else's reference.
 *
 * @returns the cart as Spree priced it for the new buyer, with their rules
 */
export async function setCartCompany(
  cartId: string,
  companyId: string | null,
): Promise<CartCompanyResult> {
  const surface = await resolveSurfaceForCart(cartId);
  try {
    const id = await requireCartId(surface, cartId);
    const cartOptions = await getCartOptions(surface);
    const cart = await withAuthRefresh((options) =>
      getClientForSurface(surface).carts.update(
        id,
        { company_id: companyId, po_number: null },
        { ...cartOptions, ...options },
      ),
    );
    updateTag(`cart${cacheTagSuffix(surface)}`);
    updateTag(`checkout${cacheTagSuffix(surface)}`);
    return {
      success: true,
      cart,
      quantityRules: await getCartQuantityRules(cart, surface),
    };
  } catch (error) {
    unstable_rethrow(error);
    return {
      success: false,
      unavailable:
        error instanceof SpreeError &&
        (Boolean(error.details?.company) ||
          // Spree answers a company and a cart that are gone the same way.
          (error.status === 404 && (await getCart(cartId, surface)) !== null)),
      error: error instanceof Error ? error.message : "",
    };
  }
}
