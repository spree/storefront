import type { RequestOptions } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { blockedCompanyIds, mayAwaitEmailConfirmation } from "@/lib/companies";
import {
  getBlockedCompanies,
  getClient,
  renewSession,
  setBlockedCompanies,
  withAuthRefresh,
} from "@/lib/spree";

// Catalog reads are cached for each customer JWT, so a buyer whose company the
// store has just approved would go on seeing pages without prices until their
// JWT runs out. Spree tells the storefront nothing at that moment, so it
// remembers which of the customer's companies can't trade, and looks at them
// again while there are any.

/** Stands beside the companies while the customer's email holds one back. */
const UNCONFIRMED_EMAIL = "email";

/** What keeps the customer's companies from trading, or null when Spree can't be asked. */
async function readBlockedCompanies(
  options?: RequestOptions,
): Promise<string[] | null> {
  const read = async (auth: RequestOptions) => {
    const { data } = await getClient().account.companies(auth);
    const blocked = blockedCompanyIds(data);
    if (data.length === 0) return blocked;

    const customer = await getClient().customer.get(auth);
    // An active company can wait for the email too, and nothing says so.
    const unconfirmed = data.some((membership) =>
      mayAwaitEmailConfirmation(customer, membership, { justRegistered: true }),
    );
    return unconfirmed ? [...blocked, UNCONFIRMED_EMAIL] : blocked;
  };
  try {
    return await (options ? read(options) : withAuthRefresh(read));
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return null;
  }
}

/**
 * Remembers which of the customer's companies can't trade. Call it from a
 * Server Action that gave them a new JWT, with its options when the session's
 * cookies are not written yet.
 *
 * @returns whether the customer's email may be what holds a company back.
 */
export async function noteBlockedCompanies(
  options?: RequestOptions,
): Promise<boolean> {
  const blocked = await readBlockedCompanies(options);
  if (blocked) await setBlockedCompanies(blocked);
  return blocked?.includes(UNCONFIRMED_EMAIL) ?? false;
}

/**
 * Renews the session when a company that could not trade now can, such as one
 * the store approved or whose customer confirmed their email on another device. Asks Spree only about a customer who has one, or whose
 * companies were never looked at. Needs a Server Action.
 *
 * @returns whether the session was renewed, so the page has to be read again.
 */
export async function renewAfterApproval(): Promise<boolean> {
  const known = await getBlockedCompanies();
  if (known?.length === 0) return false;

  const blocked = await readBlockedCompanies();
  if (!blocked) return false;

  const approved = known?.some((id) => !blocked.includes(id)) ?? false;
  // Not remembered when renewing failed, so the next visit tries again.
  if (approved && !(await renewSession())) return false;
  await setBlockedCompanies(blocked);
  return approved;
}
