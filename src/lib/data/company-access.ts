import type { CompanyMembership, RequestOptions } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import {
  BUYING_CHOICE,
  blockedCompanyIds,
  buyingChoices,
  buyingNote,
  NO_BUYING_CHOICE,
} from "@/lib/companies";
import {
  getBlockedCompanies,
  getBuyingCompany,
  getBuyingNote,
  getClient,
  renewSession,
  setBlockedCompanies,
  setBuyingCompany,
  setBuyingNote,
  withAuthRefresh,
} from "@/lib/spree";
import { everyPage } from "./utils";

// Catalog reads are cached for each customer JWT, so a buyer whose company the
// store has just approved would go on seeing pages without prices until their
// JWT runs out. Spree tells the storefront nothing at that moment, so it
// remembers which of the customer's companies can't trade, and looks at them
// again while there are any.

/** Stands beside the companies while the customer's email holds one back. */
const UNCONFIRMED_EMAIL = "email";
/** Stands for a company above the customer's own that can't trade. */
const BLOCKED_ABOVE = "parent";
/**
 * The note of someone in a company who can't buy for any. Unlike someone in
 * none, they are looked at again: a new role can let them.
 */
const MEMBER_WITHOUT_CHOICE = "member";

/**
 * Whether Spree withholds prices from a customer. Spree sends a company's
 * ancestors without their status, so for a member of an active division this
 * is the only sign that one above it can't trade. It shows only in a store
 * whose prices are for companies.
 */
async function pricesWithheld(auth: RequestOptions): Promise<boolean> {
  const { data } = await getClient().products.list({ limit: 1 }, auth);
  return !!data[0]?.pricing_access;
}

/**
 * Notes whether the customer has a choice of whom to buy for, which the header
 * then offers without asking about anyone else. Someone in no company costs no
 * request. A failure leaves the note as it was.
 */
async function noteBuyingChoices(
  memberships: CompanyMembership[],
  auth: RequestOptions,
): Promise<void> {
  try {
    if (memberships.length === 0) return await setBuyingNote(NO_BUYING_CHOICE);
    const [companies, channel] = await Promise.all([
      everyPage((page) => getClient().companies.list(page, auth)),
      getClient().channel.get(),
    ]);
    const choices = buyingChoices(
      { companies, memberships },
      { companyRequired: channel.storefront_access === "company_required" },
    );
    const note = buyingNote(choices);
    // Spree no longer implies the company that was their only one, and their
    // cart is for it. The pages have to name it from now on.
    const implied = await getBuyingNote();
    if (
      note === BUYING_CHOICE &&
      choices.companies.some(({ id }) => id === implied) &&
      implied &&
      !(await getBuyingCompany())
    ) {
      await setBuyingCompany({ id: implied, refused: false });
    }
    await setBuyingNote(
      note === NO_BUYING_CHOICE ? MEMBER_WITHOUT_CHOICE : note,
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
  }
}

/** What keeps the customer's companies from trading; null if Spree can't be asked. */
async function readBlockedCompanies(
  options?: RequestOptions,
): Promise<string[] | null> {
  const read = async (auth: RequestOptions) => {
    const { data } = await getClient().account.companies(auth);
    const blocked = blockedCompanyIds(data);
    await noteBuyingChoices(data, auth);
    if (data.length === 0) return blocked;

    // An active company can wait for the email too.
    const unconfirmed = data.some(
      ({ company }) => company.awaiting_email_confirmation,
    );
    const mayBeBlockedAbove =
      blocked.length === 0 &&
      !unconfirmed &&
      data.some(({ company }) => company.parent_id !== null);
    if (unconfirmed) blocked.push(UNCONFIRMED_EMAIL);
    if (mayBeBlockedAbove && (await pricesWithheld(auth))) {
      blocked.push(BLOCKED_ABOVE);
    }
    return blocked;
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
 * Remembers which of the customer's companies can't trade, and whether they
 * have a choice of whom to buy for. Call it from a
 * Server Action that gave them a new JWT, with its options when the session's
 * cookies are not written yet.
 *
 * @returns whether the customer's email holds a company back.
 */
export async function noteBlockedCompanies(
  options?: RequestOptions,
): Promise<boolean> {
  const blocked = await readBlockedCompanies(options);
  if (blocked) await setBlockedCompanies(blocked);
  return blocked?.includes(UNCONFIRMED_EMAIL) ?? false;
}

/**
 * Renews the session when something that kept a company from trading is gone:
 * the store approved it, say, or the customer confirmed their email on another
 * device. Asks Spree only about a customer who has such a company, or whose
 * companies were never looked at. Someone in a company is also looked at when
 * `sessionRenewed`, about once an hour: whom they may buy for can have changed.
 * Needs a Server Action.
 *
 * @returns whether the session was renewed, so the page has to be read again.
 */
export async function renewAfterApproval({
  sessionRenewed = false,
} = {}): Promise<boolean> {
  const known = await getBlockedCompanies();
  const note = await getBuyingNote();
  const isCurrent =
    note !== undefined && !(sessionRenewed && note !== NO_BUYING_CHOICE);
  if (known?.length === 0 && isCurrent) return false;

  const blocked = await readBlockedCompanies();
  if (!blocked) return false;

  const approved = known?.some((id) => !blocked.includes(id)) ?? false;
  // Not remembered when renewing failed, so the next visit tries again.
  if (approved && !(await renewSession())) return false;
  await setBlockedCompanies(blocked);
  return approved;
}
