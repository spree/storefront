"use server";

import {
  type Address,
  type AddressCreateParams,
  type Cart,
  type Company,
  type CompanyInvitation,
  type CompanyMembership,
  type CompanyRole,
  type Order,
  type OrderGroup,
  type PaginatedResponse,
  type RequestOptions,
  SpreeError,
} from "@spree/sdk";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  type CompanyDetails,
  type CompanyRefusal,
  canRegisterCompany,
  companyRefusal,
  type InvitationProblem,
  invitationProblem,
  soleBuyingCompany,
} from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  clearCompanyDraft,
  getAccessToken,
  getBuyerIpOptions,
  getClient,
  getCompanyDraft,
  getLocaleOptions,
  renewSession,
  withAuthRefresh,
} from "@/lib/spree";
import { PURCHASE_EXPAND } from "@/lib/utils/purchase";
import { noteBlockedCompanies } from "./company-access";
import { getCustomer } from "./customer";
import {
  type CustomFieldErrors,
  customFieldErrors,
  listFillableFields,
  savedFieldValues,
} from "./shopper-fields";
import { getStore } from "./store";
import { withFallback } from "./utils";

/** A company the buyer was added to, with their role in it. */
export type CompanyMember = CompanyMembership & { company: Company };

/** The buyer's company memberships in this store, each with its node. */
export async function getCompanyMemberships(): Promise<
  CompanyRead<CompanyMember[]>
> {
  return companyRead(async (options) => {
    const { data } = await getClient().account.companies(options);
    return data;
  });
}

/**
 * Names the company on a cart that has not named one, when the buyer can buy
 * for exactly one.
 *
 * The server will not infer this. A cart offers a company's sites only once
 * it names the company, deliberately — a membership is standing, not a
 * decision about who this particular purchase is for. Choosing is the
 * storefront's job, and a buyer with a single active company has nothing to
 * choose between, so checkout chooses for them rather than hiding their
 * employer's sites behind a picker with one option.
 *
 * Several are left alone: picking one would be guessing which
 * business is being bought for, and the wrong guess invoices the wrong one.
 *
 * @returns the cart as the server left it, repriced for the company, or null
 *   when nothing was written — callers keep the cart they already had.
 */
export async function adoptSoleStandingCompany(
  cart: Cart,
): Promise<Cart | null> {
  if (cart.company_id) return null;

  const memberships = await getCompanyMemberships();
  const company = memberships.success
    ? soleBuyingCompany(memberships.data)
    : null;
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
 *
 * `ownMembership` is a change to which companies the customer belongs to. It
 * renews their session, so catalogs and prices follow at once.
 */
async function companyWrite<T>(
  fn: (options: RequestOptions) => Promise<T>,
  { ownMembership = false } = {},
): Promise<CompanyWrite<T>> {
  try {
    // The shopper's language, so a rule that refuses comes back translated.
    const { locale } = await getLocaleOptions();
    const data = await withAuthRefresh((options) => fn({ ...options, locale }));
    // Writing the new session's cookies reads the page again as well.
    if (ownMembership) {
      await renewSession();
      await noteBlockedCompanies();
    } else {
      refresh();
    }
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
 * What the account shows about companies: the section of a `member`, or to
 * someone without a company the offer to `register` one, when the store takes
 * registrations. A guest is not asked about, and a failed request shows
 * neither rather than failing the account.
 */
export type CompanyEntry = "member" | "register" | null;

export async function getCompanyEntry(): Promise<CompanyEntry> {
  if (!(await getAccessToken())) return null;
  const memberships = await getCompanyMemberships();
  if (!memberships.success) return null;
  if (memberships.data.length > 0) return "member";
  return (await getStore()).company_registration ? "register" : null;
}

/** A company's name and fields as a form shows them. */
export interface EnteredCompany {
  name: string;
  values: ShopperFields["values"];
}

/** The company fields the store asks for at registration, none filled in. */
export async function getCompanyFields(): Promise<ShopperFields> {
  try {
    const definitions = await listFillableFields(
      getClient(),
      "company",
      await getLocaleOptions(),
    );
    return { definitions, values: {}, failed: false };
  } catch (error) {
    unstable_rethrow(error);
    console.error(error);
    return { definitions: [], values: {}, failed: true };
  }
}

/**
 * The company Spree refuses to register another one beside, or null when it
 * refused for another reason. The browser may never have heard that an earlier
 * press registered it, such as when the connection dropped.
 */
async function companyRegisteredBefore(
  error: unknown,
  options: RequestOptions,
): Promise<Company | null> {
  // Spree has no code for this, only an error about no field in particular.
  if (!(error instanceof SpreeError) || !error.details?.base) return null;
  const memberships = await getClient()
    .account.companies(options)
    .catch(() => null);
  return (
    memberships?.data.find((membership) => !canRegisterCompany([membership]))
      ?.company ?? null
  );
}

/**
 * Registers a company with the signed-in customer as its Admin. It waits for
 * the store's approval, unless the store approves every company at once. For a
 * customer who has registered one already, it gives that one.
 */
export async function registerCompany(
  params: CompanyDetails,
): Promise<CompanyWrite<Company> & Partial<CustomFieldErrors>> {
  // Kept from the request that was refused, for the messages beside its fields.
  let fieldErrors: Partial<CustomFieldErrors> = {};
  const result = await companyWrite(
    async (options) => {
      try {
        return await getClient().companies.create(
          { name: params.name, custom_fields: params.customFields },
          options,
        );
      } catch (error) {
        fieldErrors = customFieldErrors(error, params.customFields);
        const registered = await companyRegisteredBefore(error, options);
        if (registered) return registered;
        throw error;
      }
    },
    { ownMembership: true },
  );
  if (result.success) await clearCompanyDraft();
  return { ...result, ...fieldErrors };
}

/**
 * The company the customer entered when they signed up, in a store that had
 * them confirm their email first, as the inputs of `fields` hold it.
 */
export async function getEnteredCompany({
  definitions,
  failed,
}: ShopperFields): Promise<EnteredCompany | null> {
  const customer = await getCustomer();
  const draft = customer && (await getCompanyDraft(customer.id));
  return (
    draft && {
      name: draft.name,
      // Without the fields, as they were sent: the form asks for the fields
      // again, and then shows the answers of those it finds.
      values: failed
        ? Object.fromEntries(
            draft.customFields.map(({ key, value }) => [key, value]),
          )
        : savedFieldValues(definitions, draft.customFields),
    }
  );
}

export interface CompanyStanding {
  /** Every company the customer may act for, those below their own included. */
  companies: Company[];
  /** The ones they were added to, with their role in each. */
  memberships: CompanyMembership[];
}

/** Every company the customer may act for, those below their own included. */
export async function getActableCompanies(): Promise<CompanyRead<Company[]>> {
  return companyRead((options) =>
    everyPage((page) => getClient().companies.list(page, options)),
  );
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

/** Ends the customer's own membership. The caller moves them off the page. */
export async function leaveCompany(
  companyId: string,
  membershipId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite(
    (options) =>
      getClient().companies.members.delete(companyId, membershipId, options),
    { ownMembership: true },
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
 * One of a company's orders, whoever placed it, or null when the customer may
 * not see it. An order group's id gives the whole checkout.
 */
export async function getCompanyOrder(
  companyId: string,
  orderId: string,
): Promise<CompanyRead<Order | OrderGroup | null>> {
  return companyRead(async (options) => {
    try {
      return await getClient().companies.orders.get(
        companyId,
        orderId,
        { expand: PURCHASE_EXPAND },
        options,
      );
    } catch (error) {
      if (error instanceof SpreeError && error.code === "order_not_found") {
        return null;
      }
      throw error;
    }
  });
}

export type CompanyInvitationLookup =
  | { found: true; invitation: CompanyInvitation }
  | { found: false; reason: InvitationProblem };

/** The invitation an emailed token belongs to, or why it can't be accepted. */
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
    const reason = invitationProblem(error);
    if (reason === "error") console.error(error);
    return { found: false, reason };
  }
}

/**
 * Accepts an invitation as the signed-in customer. A new person registers and
 * joins at once instead, with `register` in `customer.ts`.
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
    { ownMembership: true },
  );
}
