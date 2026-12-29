"use server";

import type {
  Address,
  AddressCreateParams,
  Cart,
  Company,
  CompanyInvitation,
  CompanyMembership,
  CompanyRole,
  Order,
  PaginatedResponse,
  RequestOptions,
} from "@spree/sdk";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { type CompanyRefusal, companyRefusal } from "@/lib/companies";
import {
  getAccessToken,
  getBuyerIpOptions,
  getClient,
  withAuthRefresh,
} from "@/lib/spree";
import { PURCHASE_EXPAND } from "@/lib/utils/purchase";
import { withFallback } from "./utils";

/** The buyer's company memberships in this store, each with its node. */
export async function getCompanyMemberships() {
  return withFallback(
    async () => {
      return withAuthRefresh(async (options) => {
        return getClient().account.companies(options);
      });
    },
    { data: [] as Array<{ company: Company }> },
  );
}

/**
 * Names the company on a cart that has not named one, when the buyer belongs
 * to exactly one.
 *
 * The server will not infer this. A cart offers a company's sites only once
 * it names the company, deliberately — a membership is standing, not a
 * decision about who this particular purchase is for. Choosing is the
 * storefront's job, and a buyer with a single membership has nothing to
 * choose between, so checkout chooses for them rather than hiding their
 * employer's sites behind a picker with one option.
 *
 * Several memberships are left alone: picking one would be guessing which
 * business is being bought for, and the wrong guess invoices the wrong one.
 *
 * @returns the cart as the server left it, repriced for the company, or null
 *   when nothing was written — callers keep the cart they already had.
 */
export async function adoptSoleStandingCompany(
  cart: Cart,
): Promise<Cart | null> {
  if (cart.company_id) return null;

  const { data: memberships } = await getCompanyMemberships();
  if (memberships.length !== 1) return null;

  const company = memberships[0]?.company;
  if (!company) return null;

  return withFallback(async () => {
    return withAuthRefresh(async (options) => {
      return getClient().carts.update(
        cart.id,
        { company_id: company.id },
        options,
      );
    });
  }, null);
}

/**
 * Which addresses checkout may offer for this cart — the buyer's own book
 * plus the sites of the company the cart names, each carrying the book it
 * came out of so the picker can label them.
 *
 * The cart is asked rather than the two books separately, because the cart
 * decides what it will accept. Rebuilding the list here is how a picker ends
 * up offering a site the cart then refuses an id from, silently.
 *
 * Requires a signed-in customer. A guest has no book and no company, so
 * callers skip it rather than spend a failing round-trip.
 */
export async function getCartAddresses(cartId: string): Promise<Address[]> {
  return withFallback(async () => {
    const { data } = await withAuthRefresh(async (options) => {
      return getClient().carts.addresses.list(cartId, undefined, options);
    });
    return data;
  }, []);
}

/** What a company page asked for, or why Spree would not give it. */
export type CompanyRead<T> =
  | { success: true; data: T }
  | { success: false; reason: CompanyRefusal };

/** A change to a company, or why Spree refused it, in its own words. */
export type CompanyWrite<T = undefined> =
  | { success: true; data: T }
  | { success: false; reason: CompanyRefusal; error: string };

async function companyRead<T>(
  fn: (options: RequestOptions) => Promise<T>,
): Promise<CompanyRead<T>> {
  try {
    return { success: true, data: await withAuthRefresh(fn) };
  } catch (error) {
    unstable_rethrow(error);
    const reason = companyRefusal(error);
    if (reason === "error") console.error(error);
    return { success: false, reason };
  }
}

/**
 * Runs a change and reads the page's data again, so what it lists and what it
 * lets the customer do are current. A refusal does that too: it means the page
 * offered something it no longer should.
 */
async function companyWrite<T>(
  fn: (options: RequestOptions) => Promise<T>,
  { rereadPage = true } = {},
): Promise<CompanyWrite<T>> {
  try {
    const data = await withAuthRefresh(fn);
    if (rereadPage) refresh();
    return { success: true, data };
  } catch (error) {
    unstable_rethrow(error);
    const reason = companyRefusal(error);
    if (reason === "error") console.error(error);
    if (reason === "forbidden" || reason === "not_found") refresh();
    return {
      success: false,
      reason,
      error: error instanceof Error ? error.message : "",
    };
  }
}

/** Every record of a list, however many pages it takes. */
async function everyPage<T>(
  list: (page: {
    page: number;
    limit: number;
  }) => Promise<PaginatedResponse<T>>,
): Promise<T[]> {
  const limit = 100;
  const first = await list({ page: 1, limit });
  const rest = await Promise.all(
    Array.from({ length: Math.max(first.meta.pages - 1, 0) }, (_, index) =>
      list({ page: index + 2, limit }),
    ),
  );
  return [first, ...rest].flatMap((response) => response.data);
}

/**
 * Whether the account shows its company section. A guest is not asked about,
 * and a failed request hides the section rather than failing the account.
 */
export async function belongsToCompany(): Promise<boolean> {
  if (!(await getAccessToken())) return false;
  const { data } = await getCompanyMemberships();
  return data.length > 0;
}

export interface CompanyStanding {
  /** Every company the customer may act for, those below their own included. */
  companies: Company[];
  /** The ones they were added to, with their role in each. */
  memberships: CompanyMembership[];
}

/** The companies the customer may act for, and what they may do for each. */
export async function getCompanyStanding(): Promise<
  CompanyRead<CompanyStanding>
> {
  return companyRead(async (options) => {
    const client = getClient();
    const [companies, memberships] = await Promise.all([
      everyPage((page) => client.companies.list(page, options)),
      client.account.companies(options),
    ]);
    return { companies, memberships: memberships.data };
  });
}

export async function getCompanyMembers(
  companyId: string,
): Promise<CompanyRead<CompanyMembership[]>> {
  return companyRead((options) =>
    everyPage((page) =>
      getClient().companies.members.list(companyId, page, options),
    ),
  );
}

/** The roles the customer may give. Needs `write_company_members`. */
export async function getGrantableRoles(
  companyId: string,
): Promise<CompanyRead<CompanyRole[]>> {
  return companyRead((options) =>
    everyPage((page) =>
      getClient().companies.roles.list(companyId, page, options),
    ),
  );
}

/** The invitations nobody has answered yet. */
export async function getCompanyInvitations(
  companyId: string,
): Promise<CompanyRead<CompanyInvitation[]>> {
  return companyRead((options) =>
    everyPage((page) =>
      getClient().companies.invitations.list(companyId, page, options),
    ),
  );
}

/**
 * Emails an invitation with a role. A customer with an account gets one too:
 * they join only by accepting it.
 */
export async function inviteCompanyMember(
  companyId: string,
  params: { email: string; roleId: string },
): Promise<CompanyWrite<CompanyInvitation>> {
  return companyWrite((options) =>
    getClient().companies.members.create(
      companyId,
      { customer_email: params.email, role_id: params.roleId },
      options,
    ),
  );
}

export async function changeCompanyMemberRole(
  companyId: string,
  membershipId: string,
  roleId: string,
): Promise<CompanyWrite<CompanyMembership>> {
  return companyWrite((options) =>
    getClient().companies.members.update(
      companyId,
      membershipId,
      { role_id: roleId },
      options,
    ),
  );
}

export async function removeCompanyMember(
  companyId: string,
  membershipId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite((options) =>
    getClient().companies.members.delete(companyId, membershipId, options),
  );
}

/**
 * Ends the customer's own membership. The page is not read again: it is the
 * page of a company they just left, and the caller moves them off it.
 */
export async function leaveCompany(
  companyId: string,
  membershipId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite(
    (options) =>
      getClient().companies.members.delete(companyId, membershipId, options),
    { rereadPage: false },
  );
}

export async function revokeCompanyInvitation(
  companyId: string,
  invitationId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite((options) =>
    getClient().companies.invitations.delete(companyId, invitationId, options),
  );
}

/** A company's address book, with the entries it inherits from above. */
export async function getCompanyAddresses(
  companyId: string,
): Promise<CompanyRead<Address[]>> {
  return companyRead((options) =>
    everyPage((page) =>
      getClient().companies.addresses.list(companyId, page, options),
    ),
  );
}

export async function createCompanyAddress(
  companyId: string,
  address: AddressCreateParams,
): Promise<CompanyWrite<Address>> {
  return companyWrite((options) =>
    getClient().companies.addresses.create(companyId, address, options),
  );
}

export async function updateCompanyAddress(
  companyId: string,
  addressId: string,
  address: AddressCreateParams,
): Promise<CompanyWrite<Address>> {
  return companyWrite((options) =>
    getClient().companies.addresses.update(
      companyId,
      addressId,
      address,
      options,
    ),
  );
}

export async function deleteCompanyAddress(
  companyId: string,
  addressId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite((options) =>
    getClient().companies.addresses.delete(companyId, addressId, options),
  );
}

/**
 * The placed orders of a company and the companies below it. Without
 * `read_company_orders` Spree returns only the customer's own.
 */
export async function getCompanyOrders(
  companyId: string,
  params: { page: number; limit: number },
): Promise<CompanyRead<PaginatedResponse<Order>>> {
  return companyRead((options) =>
    getClient().companies.orders.list(
      companyId,
      { ...params, sort: "-completed_at" },
      options,
    ),
  );
}

/**
 * One of a company's orders by its number. Read from the company's list,
 * because `GET /orders/:id` finds only orders the customer placed themselves.
 */
export async function getCompanyOrder(
  companyId: string,
  number: string,
): Promise<CompanyRead<Order | null>> {
  return companyRead(async (options) => {
    const { data } = await getClient().companies.orders.list(
      companyId,
      { q: { number_eq: number }, limit: 1, expand: PURCHASE_EXPAND },
      options,
    );
    return data[0] ?? null;
  });
}

export type CompanyInvitationLookup =
  | { found: true; invitation: CompanyInvitation }
  | { found: false; reason: "invalid" | "error" };

/**
 * The invitation an emailed token belongs to. Spree does not say whether a
 * token it refuses is expired, revoked or used; all are "invalid". Any other
 * failure is "error", so the page offers a retry instead of calling a good
 * link broken.
 */
export async function getCompanyInvitation(
  token: string,
): Promise<CompanyInvitationLookup> {
  try {
    const invitation = await getClient().companyInvitations.lookup(
      encodeURIComponent(token),
      { expand: ["company"] },
      await getBuyerIpOptions(),
    );
    return { found: true, invitation };
  } catch (error) {
    unstable_rethrow(error);
    const reason = companyRefusal(error);
    if (reason === "not_found") return { found: false, reason: "invalid" };
    console.error(error);
    return { found: false, reason: "error" };
  }
}

/**
 * Accepts an invitation as the signed-in customer. Spree can also register the
 * person here, but that takes no custom fields or terms consent and signs
 * nobody in, so a new person registers as anyone does and then accepts.
 */
export async function acceptCompanyInvitation(
  token: string,
): Promise<CompanyWrite<CompanyMembership>> {
  return companyWrite(
    (options) =>
      getClient().companyInvitations.accept(
        encodeURIComponent(token),
        undefined,
        options,
      ),
    { rereadPage: false },
  );
}
