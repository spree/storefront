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
  type TaxExemptionCertificate,
  type TaxExemptionReason,
  type TaxIdentifier,
  type TaxIdentifierKind,
} from "@spree/sdk";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { toCountryCode } from "@/lib/codes";
import {
  buyableCompanies,
  type CompanyDetails,
  type CompanyRefusal,
  canRegisterCompany,
  certificateContentType,
  companyRefusal,
  type InvitationProblem,
  invitationProblem,
  MAX_CERTIFICATE_BYTES,
  soleBuyingCompany,
  type TaxNumber,
} from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  getAccessToken,
  getBuyerIpOptions,
  getClient,
  getLocaleOptions,
  renewSession,
  withAuthRefresh,
} from "@/lib/spree";
import { ORDER_DETAIL_EXPAND } from "@/lib/utils/purchase";
import { noteBlockedCompanies } from "./company-access";
import {
  type CompanyDetailErrors,
  customFieldErrors,
  listFillableFields,
  taxNumberError,
} from "./shopper-fields";
import { getStore } from "./store";
import { everyPage, withFallback } from "./utils";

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

/**
 * What the account shows about companies: the section of a `member`, quick
 * order too for a `buyer`, a member who can buy for one of them now, or to
 * someone without a company the offer to `register` one, when the store takes
 * registrations. A guest is not asked about, and a failed request shows
 * neither rather than failing the account.
 */
export type CompanyEntry = "buyer" | "member" | "register" | null;

export async function getCompanyEntry(): Promise<CompanyEntry> {
  if (!(await getAccessToken())) return null;
  const memberships = await getCompanyMemberships();
  if (!memberships.success) return null;
  if (memberships.data.length === 0) {
    return (await getStore()).company_registration ? "register" : null;
  }
  // From every company they may act for, as the quick order page decides it: a
  // membership alone doesn't tell of a suspended parent, or of a division.
  const companies = await getActableCompanies();
  return companies.success && buyableCompanies(companies.data).length > 0
    ? "buyer"
    : "member";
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
): Promise<CompanyWrite<Company> & Partial<CompanyDetailErrors>> {
  // Kept from the request that was refused, for the messages beside its fields.
  let fieldErrors: Partial<CompanyDetailErrors> = {};
  const result = await companyWrite(
    async (options) => {
      try {
        return await getClient().companies.create(
          {
            name: params.name,
            custom_fields: params.customFields,
            ...(params.taxNumber && { tax_identifiers: [params.taxNumber] }),
          },
          options,
        );
      } catch (error) {
        fieldErrors = {
          ...customFieldErrors(error, params.customFields),
          taxNumberError: taxNumberError(error),
        };
        const registered = await companyRegisteredBefore(error, options);
        if (registered) return registered;
        throw error;
      }
    },
    { ownMembership: true },
  );
  return { ...result, ...fieldErrors };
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
 * The kinds of tax number the store knows, named in the shopper's language.
 * None when they can't be read: a form then doesn't ask for a number.
 */
export async function getTaxNumberKinds(): Promise<TaxIdentifierKind[]> {
  return withFallback(async () => {
    const { data } = await getClient().taxIdentifierKinds.list(
      await getLocaleOptions(),
    );
    return data;
  }, []);
}

export interface CompanyTax {
  /** For a division, those of the company it is part of. */
  numbers: TaxIdentifier[];
  certificates: TaxExemptionCertificate[];
}

/** A company's tax numbers and exemption certificates, newest certificate first. */
export async function getCompanyTax(
  companyId: string,
): Promise<CompanyRead<CompanyTax>> {
  return companyRead(async (options) => {
    const { taxIdentifiers, taxExemptionCertificates } = getClient().companies;
    const [numbers, certificates] = await Promise.all([
      taxIdentifiers.list(companyId, options),
      everyPage((page) =>
        taxExemptionCertificates.list(
          companyId,
          { ...page, sort: "-created_at" },
          options,
        ),
      ),
    ]);
    return { numbers: numbers.data, certificates };
  });
}

/** Adds the company's number of this kind, or replaces the one it has. */
export async function setCompanyTaxNumber(
  companyId: string,
  taxNumber: TaxNumber,
): Promise<CompanyWrite<TaxIdentifier>> {
  return companyWrite((options) =>
    getClient().companies.taxIdentifiers.set(companyId, taxNumber, options),
  );
}

export async function removeCompanyTaxNumber(
  companyId: string,
  kind: string,
): Promise<CompanyWrite<void>> {
  return companyWrite((options) =>
    getClient().companies.taxIdentifiers.delete(companyId, kind, options),
  );
}

/** Why the store lets a company buy without tax. Null when it can't be read. */
export async function getTaxExemptionReasons(): Promise<
  TaxExemptionReason[] | null
> {
  const reasons = await companyRead(async (options) => {
    const { data } = await getClient().taxExemptionReasons.list({
      ...(await getLocaleOptions()),
      ...options,
    });
    return data;
  });
  return reasons.success ? reasons.data : null;
}

/**
 * Sends an exemption certificate for the store to review. The form holds
 * `certificate_number`, `reason`, and optionally `country_code`, `state_code`,
 * `issuing_authority`, `issued_at`, `expires_at` and the document as `file`.
 */
export async function sendExemptionCertificate(
  companyId: string,
  form: FormData,
): Promise<CompanyWrite<TaxExemptionCertificate>> {
  const text = (name: string): string | null => {
    const value = form.get(name);
    return typeof value === "string" ? value.trim() || null : null;
  };
  const entry = form.get("file");
  const file = entry instanceof File && entry.size > 0 ? entry : null;
  // The form checks this too, and says so in the shopper's language.
  if (file && file.size > MAX_CERTIFICATE_BYTES) {
    return { success: false, reason: "invalid", error: "" };
  }

  // Outside the write below, so a session renewed there doesn't store the
  // file twice.
  let document_signed_id: string | undefined;
  if (file) {
    const upload = await companyWrite((options) =>
      getClient().companies.taxExemptionCertificates.upload(
        companyId,
        file,
        { filename: file.name, contentType: certificateContentType(file) },
        options,
      ),
    );
    if (!upload.success) return upload;
    document_signed_id = upload.data.signed_id;
  }

  return companyWrite((options) =>
    getClient().companies.taxExemptionCertificates.create(
      companyId,
      {
        certificate_number: text("certificate_number") ?? "",
        tax_exemption_reason_id: text("reason") ?? "",
        country_code: toCountryCode(text("country_code")) ?? null,
        state_code: text("state_code"),
        issuing_authority: text("issuing_authority"),
        issued_at: text("issued_at"),
        expires_at: text("expires_at"),
        ...(document_signed_id && { document_signed_id }),
      },
      options,
    ),
  );
}

/** Takes back a certificate the store has not decided on. */
export async function withdrawExemptionCertificate(
  companyId: string,
  certificateId: string,
): Promise<CompanyWrite<void>> {
  return companyWrite((options) =>
    getClient().companies.taxExemptionCertificates.withdraw(
      companyId,
      certificateId,
      options,
    ),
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
        { expand: ORDER_DETAIL_EXPAND },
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
