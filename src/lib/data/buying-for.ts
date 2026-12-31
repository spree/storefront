"use server";

import { type Cart, SpreeError } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  BUYING_CHOICE,
  type BuyingChoices,
  buyingChoices,
} from "@/lib/companies";
import {
  getAccessToken,
  getCartOptions,
  getClient,
  requireCartId,
  setBuyingCompany,
  setBuyingNote,
  withAuthRefresh,
} from "@/lib/spree";
import { followCart, isCompanyRefused } from "./buying-company";
import { getCart, lookUpCart } from "./cart";
import { getActableCompanies, getCompanyMemberships } from "./companies";
import { renewAfterApproval } from "./company-access";
import { getCartQuantityRules, type QuantityRules } from "./quantity-rules";

/**
 * Who the signed-in customer may buy for, or null for a guest and when it
 * could not be read. A customer in no company costs one request.
 */
export async function getBuyingChoices(): Promise<BuyingChoices | null> {
  if (!(await getAccessToken())) return null;
  const own = await getCompanyMemberships();
  if (!own.success) return null;
  if (own.data.length === 0) {
    return buyingChoices(
      { companies: [], memberships: [] },
      { companyRequired: false },
    );
  }

  try {
    const [companies, channel] = await Promise.all([
      getActableCompanies(),
      getClient().channel.get(),
    ]);
    if (!companies.success) return null;
    return buyingChoices(
      { companies: companies.data, memberships: own.data },
      { companyRequired: channel.storefront_access === "company_required" },
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

/**
 * Looks at the customer's companies again, for a page that found a choice
 * where one company was noted. Until the note says so, the pages name no
 * company, which Spree takes for the customer themselves once there are two.
 * Writing the note renders the page again.
 */
export async function noteNewChoice(): Promise<void> {
  await renewAfterApproval({ sessionRenewed: true });
}

export type CartCompanyResult =
  | {
      success: true;
      cart: Cart;
      quantityRules: QuantityRules;
    }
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
  try {
    const id = await requireCartId(cartId);
    const cartOptions = await getCartOptions();
    const cart = await withAuthRefresh((options) =>
      getClient().carts.update(
        id,
        { company_id: companyId, po_number: null },
        { ...cartOptions, ...options },
      ),
    );
    updateTag("cart");
    updateTag("checkout");
    // Whoever chooses has a choice, whatever was noted when they signed in.
    if (companyId) await setBuyingNote(BUYING_CHOICE);
    await followCart(cart);
    return {
      success: true,
      cart,
      quantityRules: await getCartQuantityRules(cart),
    };
  } catch (error) {
    unstable_rethrow(error);
    return {
      success: false,
      unavailable:
        error instanceof SpreeError &&
        (Boolean(error.details?.company) ||
          // Spree answers a company and a cart that are gone the same way.
          (error.status === 404 && (await getCart(cartId)) !== null)),
      error: error instanceof Error ? error.message : "",
    };
  }
}

/**
 * Chooses who a customer without a cart browses for: a company, or with null
 * themselves. The next cart is for the same buyer.
 *
 * The page may not know of a cart yet: one on the customer's account just after
 * they signed in, or one from another tab. The choice then goes to that cart,
 * which would undo it otherwise.
 */
export async function chooseCompany(
  companyId: string | null,
): Promise<{ success: true; cart: null } | CartCompanyResult> {
  const existing = await lookUpCart();
  // A cart that could not be read may be there, and would undo the choice.
  if (!existing.success) {
    return { success: false, unavailable: false, error: "" };
  }
  if (existing.cart) return setCartCompany(existing.cart.id, companyId);

  if (companyId !== null) {
    if (!(await getAccessToken()) || (await isCompanyRefused(companyId))) {
      return { success: false, unavailable: true, error: "" };
    }
    await setBuyingNote(BUYING_CHOICE);
  }
  await setBuyingCompany(companyId ? { id: companyId, refused: false } : null);
  return { success: true, cart: null };
}
