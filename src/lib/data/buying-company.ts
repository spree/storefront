import type { Cart } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { companyToRemember, isBuyingRefusal } from "@/lib/companies";
import {
  getBuyingCompany,
  getBuyingNote,
  getClient,
  getLiveAccessToken,
  setBuyingCompany,
} from "@/lib/spree";
import { withTimeout } from "@/lib/utils/with-timeout";

// Pages can't ask the cart who they are for: that would cost a request before
// any of them renders. A cookie holds a copy of the cart's company instead.
// Every action that answers with the cart brings the copy up to date, which
// also renders the page again (Next.js does so when an action sets a cookie).
// Before there is a cart, the cookie holds what the customer chose for the next.

/** Makes the pages follow the company the cart is for. Needs a Server Action. */
export async function followCart(
  cart: Pick<Cart, "company_id"> | null,
): Promise<void> {
  const held = await getBuyingCompany();
  const next = companyToRemember(cart, held, await getBuyingNote());
  // Only a change is written, or every cart read would render the page again.
  if (next !== held) await setBuyingCompany(next);
}

/**
 * How long a cart waits to hear about its company. A stalled read is retried
 * for over half a minute, and every later Server Action would wait behind it.
 */
const REFUSAL_TIMEOUT_MS = 3_000;

/**
 * Whether Spree refuses this customer the company, or null when it could not
 * be asked in time, which says nothing about the company.
 */
export async function isCompanyRefused(
  company: string,
): Promise<boolean | null> {
  const token = await getLiveAccessToken();
  if (!token) return null;
  const ask = async () => {
    try {
      await getClient().products.list(
        { limit: 1, fields: ["id"] },
        { token, company },
      );
      return false;
    } catch (error) {
      unstable_rethrow(error);
      if (isBuyingRefusal(error)) return true;
      console.error(error);
      return null;
    }
  };
  return withTimeout<boolean | null>(ask(), REFUSAL_TIMEOUT_MS, null);
}

/**
 * Drops the remembered company when Spree refuses it. A cart goes on naming a
 * company the customer lost, so the refusal is kept beside its id: the pages
 * stop sending it and the customer is told once.
 *
 * Takes the cart as a promise to ask about the company meanwhile. Only a
 * customer who chose a company waits for that.
 *
 * @returns whether to tell the customer.
 */
export async function dropRefusedCompany(
  cart: Promise<Pick<Cart, "company_id"> | null>,
): Promise<boolean> {
  const held = await getBuyingCompany();
  if (!held) return false;
  const [current, refused] = await Promise.all([
    cart,
    isCompanyRefused(held.id),
  ]);
  // Without an answer a refused company stays refused, or the customer would be
  // told again after every outage.
  if (refused === null) return false;
  if (current && current.company_id !== held.id) return false;
  if (refused !== held.refused) {
    await setBuyingCompany({ id: held.id, refused });
  }
  return refused && !held.refused;
}
