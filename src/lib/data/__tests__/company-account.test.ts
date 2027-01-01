import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  renewSession: vi.fn(),
  noteBlockedCompanies: vi.fn(),
  store: { company_registration: false },
  accessToken: "jwt" as string | undefined,
  client: {
    account: { companies: vi.fn() },
    companies: {
      list: vi.fn(),
      create: vi.fn(),
      members: {
        list: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn(),
      },
      addresses: { delete: vi.fn() },
      taxExemptionCertificates: { upload: vi.fn(), create: vi.fn() },
      orders: { get: vi.fn() },
    },
    companyInvitations: { lookup: vi.fn(), accept: vi.fn() },
    customFieldDefinitions: { list: vi.fn() },
  },
}));
const { client, refresh, renewSession } = mocks;
const AUTH = { token: "jwt" };
// Changes also send the shopper's language, for the refusals Spree words.
const AUTH_IN_LANGUAGE = { ...AUTH, locale: "de" };

vi.mock("@/lib/spree", () => ({
  getClient: () => mocks.client,
  getAccessToken: () => Promise.resolve(mocks.accessToken),
  getBuyerIpOptions: () => Promise.resolve({}),
  renewSession: mocks.renewSession,
  getLocaleOptions: () => Promise.resolve({ locale: "de", country: "DE" }),
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "jwt" }),
  isAuthError: (error: unknown) =>
    error instanceof SpreeError && error.status === 401,
}));
vi.mock("@/lib/data/storefront-access", () => ({
  isSignInRequired: async () => true,
}));
vi.mock("../company-access", () => ({
  noteBlockedCompanies: mocks.noteBlockedCompanies,
}));
vi.mock("../store", () => ({ getStore: async () => mocks.store }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));

import {
  acceptCompanyInvitation,
  changeCompanyMemberRole,
  deleteCompanyAddress,
  getCompanyEntry,
  getCompanyFields,
  getCompanyInvitation,
  getCompanyMembers,
  getCompanyOrder,
  getCompanyStanding,
  inviteCompanyMember,
  leaveCompany,
  registerCompany,
  sendExemptionCertificate,
} from "../companies";

const refused = (status: number, message = "Refused", code = "x") =>
  new SpreeError({ error: { code, message } }, status);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.accessToken = "jwt";
  mocks.store.company_registration = false;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("getCompanyEntry", () => {
  const company = {
    id: "comp_1",
    name: "Acme",
    status: "active",
    ancestors: [],
    permissions: ["write_company_carts"],
  };

  const listed = (...data: object[]) => ({ data, meta: { pages: 1 } });

  it("shows the section to a member, whatever the store allows", async () => {
    const suspended = { ...company, status: "suspended" };
    client.account.companies.mockResolvedValue({
      data: [{ id: "cmem_1", company: suspended }],
    });
    client.companies.list.mockResolvedValue(listed(suspended));
    expect(await getCompanyEntry()).toBe("member");
  });

  it("adds quick order for a member who can buy for an active company", async () => {
    client.account.companies.mockResolvedValue({
      data: [{ id: "cmem_1", company }],
    });
    client.companies.list.mockResolvedValue(listed(company));
    expect(await getCompanyEntry()).toBe("buyer");
  });

  it("leaves quick order out when a company between is suspended", async () => {
    const group = { ...company, id: "comp_group", permissions: [] };
    const parent = {
      ...company,
      id: "comp_parent",
      status: "suspended",
      ancestors: [{ id: "comp_group", name: "Group" }],
    };
    const division = {
      ...company,
      ancestors: [
        { id: "comp_group", name: "Group" },
        { id: "comp_parent", name: "Parent" },
      ],
    };
    client.account.companies.mockResolvedValue({
      data: [
        { id: "cmem_1", company: group },
        { id: "cmem_2", company: division },
      ],
    });
    client.companies.list.mockResolvedValue(listed(group, parent, division));
    expect(await getCompanyEntry()).toBe("member");
  });

  it("offers registration only where the store takes it", async () => {
    client.account.companies.mockResolvedValue({ data: [] });
    expect(await getCompanyEntry()).toBeNull();
    mocks.store.company_registration = true;
    expect(await getCompanyEntry()).toBe("register");
  });

  it("shows neither when Spree can't be asked", async () => {
    mocks.store.company_registration = true;
    client.account.companies.mockRejectedValueOnce(new Error("down"));
    expect(await getCompanyEntry()).toBeNull();
  });

  it("does not ask about a guest", async () => {
    mocks.accessToken = undefined;
    expect(await getCompanyEntry()).toBeNull();
    expect(client.account.companies).not.toHaveBeenCalled();
  });
});

describe("registerCompany", () => {
  const fields = [{ key: "company.vat", value: "123" }];

  it("registers with the store's fields and renews the session", async () => {
    client.companies.create.mockResolvedValue({ id: "comp_1" });

    expect(
      await registerCompany({ name: "Acme", customFields: fields }),
    ).toEqual({ success: true, data: { id: "comp_1" } });
    expect(client.companies.create).toHaveBeenCalledWith(
      { name: "Acme", custom_fields: fields },
      AUTH_IN_LANGUAGE,
    );
    expect(renewSession).toHaveBeenCalledOnce();
    expect(mocks.noteBlockedCompanies).toHaveBeenCalledOnce();
  });

  it("sends the tax number and returns what the store refused about it", async () => {
    client.companies.create.mockRejectedValue(
      new SpreeError(
        {
          error: {
            code: "validation_error",
            message: "Tax identifiers[0] value is invalid",
            details: { "tax_identifiers[0].value": ["is invalid"] },
          },
        },
        422,
      ),
    );
    const taxNumber = { kind: "eu_vat", value: "DE1" };

    expect(
      await registerCompany({ name: "Acme", customFields: [], taxNumber }),
    ).toMatchObject({ success: false, taxNumberError: "is invalid" });
    expect(client.companies.create).toHaveBeenCalledWith(
      { name: "Acme", custom_fields: [], tax_identifiers: [taxNumber] },
      AUTH_IN_LANGUAGE,
    );
  });

  it("says when the store stopped taking registrations", async () => {
    client.companies.create.mockRejectedValue(
      refused(403, "Closed", "company_registration_disabled"),
    );
    expect(
      await registerCompany({ name: "Acme", customFields: [] }),
    ).toMatchObject({ success: false, reason: "registration_closed" });
    expect(renewSession).not.toHaveBeenCalled();
  });

  it("gives the company an earlier press registered unheard", async () => {
    const error = new SpreeError(
      {
        error: {
          code: "validation_error",
          message: "You have already registered a company on this store",
          details: { base: ["You have already registered a company"] },
        },
      },
      422,
    );
    client.companies.create.mockRejectedValue(error);
    client.account.companies.mockResolvedValueOnce({
      data: [
        { company: { id: "comp_div", parent_id: "comp_0" } },
        { company: { id: "comp_1", parent_id: null } },
      ],
    });
    expect(
      await registerCompany({ name: "Acme", customFields: [] }),
    ).toMatchObject({ success: true, data: { id: "comp_1" } });
    expect(renewSession).toHaveBeenCalledOnce();

    // Refused about the company as a whole, but not for having one.
    client.account.companies.mockResolvedValueOnce({ data: [] });
    expect(
      await registerCompany({ name: "Acme", customFields: [] }),
    ).toMatchObject({ success: false, reason: "invalid" });
  });

  it("returns what the store refused for each field", async () => {
    client.companies.create.mockRejectedValue(
      new SpreeError(
        {
          error: {
            code: "validation_error",
            message: "VAT is not valid",
            details: { "custom_fields.company.vat": ["is not valid"] },
          },
        },
        422,
      ),
    );
    expect(
      await registerCompany({ name: "Acme", customFields: fields }),
    ).toMatchObject({
      success: false,
      reason: "invalid",
      fieldErrors: { "company.vat": ["is not valid"] },
    });
  });
});

describe("reading a company", () => {
  it("reads every page of a list", async () => {
    client.companies.members.list.mockImplementation(
      async (_id: string, { page }: { page: number }) => ({
        data: [{ id: `cmem_${page}` }],
        meta: { pages: 3 },
      }),
    );

    expect(await getCompanyMembers("comp_1")).toEqual({
      success: true,
      data: [{ id: "cmem_1" }, { id: "cmem_2" }, { id: "cmem_3" }],
    });
  });

  it("says why Spree refused", async () => {
    client.companies.members.list.mockRejectedValue(refused(403));
    expect(await getCompanyMembers("comp_1")).toEqual({
      success: false,
      reason: "forbidden",
    });
  });

  it("returns the companies with the customer's own memberships", async () => {
    client.companies.list.mockResolvedValue({
      data: [{ id: "comp_1" }, { id: "comp_2" }],
      meta: { pages: 1 },
    });
    client.account.companies.mockResolvedValue({ data: [{ id: "cmem_1" }] });

    expect(await getCompanyStanding()).toEqual({
      success: true,
      data: {
        companies: [{ id: "comp_1" }, { id: "comp_2" }],
        memberships: [{ id: "cmem_1" }],
      },
    });
  });

  it("opens an order whoever placed it", async () => {
    client.companies.orders.get.mockResolvedValue({ id: "or_1" });

    expect(await getCompanyOrder("comp_1", "or_1")).toEqual({
      success: true,
      data: { id: "or_1" },
    });
    expect(client.companies.orders.get).toHaveBeenCalledWith(
      "comp_1",
      "or_1",
      expect.anything(),
      AUTH,
    );
  });

  it("tells a missing order from a company they can't act for", async () => {
    client.companies.orders.get.mockRejectedValueOnce(
      refused(404, "Gone", "order_not_found"),
    );
    expect(await getCompanyOrder("comp_1", "or_1")).toEqual({
      success: true,
      data: null,
    });
    client.companies.orders.get.mockRejectedValueOnce(
      refused(404, "Gone", "record_not_found"),
    );
    expect(await getCompanyOrder("comp_1", "or_1")).toEqual({
      success: false,
      reason: "not_found",
    });
  });
});

describe("changing a company", () => {
  it("invites with the chosen role and reads the page again", async () => {
    client.companies.members.create.mockResolvedValue({ id: "cinv_1" });

    const result = await inviteCompanyMember("comp_1", {
      email: "ada@example.com",
      roleId: "crole_1",
    });

    expect(result).toEqual({ success: true, data: { id: "cinv_1" } });
    expect(client.companies.members.create).toHaveBeenCalledWith(
      "comp_1",
      { customer_email: "ada@example.com", role_id: "crole_1" },
      AUTH_IN_LANGUAGE,
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("passes on the rule that refused a change", async () => {
    client.companies.members.update.mockRejectedValue(
      refused(422, "Someone has to manage members"),
    );

    expect(
      await changeCompanyMemberRole("comp_1", "cmem_1", "crole_1"),
    ).toEqual({
      success: false,
      reason: "invalid",
      error: "Someone has to manage members",
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  // The page offered what the role no longer allows, so it is out of date.
  it.each([
    [403, "forbidden"],
    [404, "not_found"],
  ])("reads the page again after a %i", async (status, reason) => {
    client.companies.addresses.delete.mockRejectedValue(refused(status));

    expect(await deleteCompanyAddress("comp_1", "addr_1")).toMatchObject({
      success: false,
      reason,
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("renews the session after leaving, so company prices go", async () => {
    client.companies.members.delete.mockResolvedValue(undefined);

    expect(await leaveCompany("comp_1", "cmem_1")).toMatchObject({
      success: true,
    });
    expect(renewSession).toHaveBeenCalledOnce();
  });
});

describe("company invitations", () => {
  it("looks a token up without letting it change the address asked", async () => {
    client.companyInvitations.lookup.mockResolvedValue({ id: "cinv_1" });

    expect(await getCompanyInvitation("a/../b?c")).toEqual({
      found: true,
      invitation: { id: "cinv_1" },
    });
    expect(client.companyInvitations.lookup).toHaveBeenCalledWith(
      "a%2F..%2Fb%3Fc",
      { expand: ["company"] },
      {},
    );
  });

  it.each([
    [404, "company_invitation_accepted", "accepted"],
    [404, "company_invitation_expired", "expired"],
    [404, "company_invitation_revoked", "revoked"],
    [404, "record_not_found", "invalid"],
    [503, "unavailable", "error"],
  ])("reads %i %s as %s", async (status, code, reason) => {
    client.companyInvitations.lookup.mockRejectedValue(
      refused(status, "No", code),
    );
    expect(await getCompanyInvitation("t")).toEqual({ found: false, reason });
  });

  it("accepts as the signed-in customer", async () => {
    client.companyInvitations.accept.mockResolvedValue({
      company_id: "comp_1",
    });

    expect(await acceptCompanyInvitation("t")).toEqual({
      success: true,
      data: { company_id: "comp_1" },
    });
    expect(client.companyInvitations.accept).toHaveBeenCalledWith(
      "t",
      undefined,
      AUTH_IN_LANGUAGE,
    );
    // Catalogs and prices of the company follow at once.
    expect(renewSession).toHaveBeenCalledOnce();
  });
});

describe("getCompanyFields in a store that requires sign-in", () => {
  const list = client.customFieldDefinitions.list;

  it.each(["jwt", undefined])("reads them as a guest (%s)", async (token) => {
    mocks.accessToken = token;
    list.mockResolvedValueOnce({ data: [] });

    await expect(getCompanyFields()).resolves.toMatchObject({ failed: false });
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ resource_type_eq: "company" }),
      { locale: "de", country: "DE" },
    );
  });
});

describe("sendExemptionCertificate", () => {
  const { taxExemptionCertificates } = client.companies;
  const form = (file?: File): FormData => {
    const data = new FormData();
    data.set("certificate_number", " TX-1 ");
    data.set("reason", "txr_1");
    data.set("country_code", "US");
    data.set("state_code", "");
    data.set("expires_at", "2027-12-31");
    if (file) data.set("file", file);
    return data;
  };

  it("stores the document first and sends it with the rest", async () => {
    taxExemptionCertificates.upload.mockResolvedValue({ signed_id: "signed" });
    taxExemptionCertificates.create.mockResolvedValue({ id: "cert_1" });
    const file = new File(["pdf"], "form.pdf", { type: "application/pdf" });

    expect(await sendExemptionCertificate("comp_1", form(file))).toMatchObject({
      success: true,
    });
    expect(taxExemptionCertificates.create).toHaveBeenCalledWith(
      "comp_1",
      {
        certificate_number: "TX-1",
        tax_exemption_reason_id: "txr_1",
        country_code: "US",
        state_code: null,
        issuing_authority: null,
        issued_at: null,
        expires_at: "2027-12-31",
        document_signed_id: "signed",
      },
      AUTH_IN_LANGUAGE,
    );
  });

  it("sends nothing when the document was refused", async () => {
    taxExemptionCertificates.upload.mockRejectedValue(refused(422, "Too big"));
    const file = new File(["pdf"], "form.pdf", { type: "application/pdf" });

    expect(await sendExemptionCertificate("comp_1", form(file))).toEqual({
      success: false,
      reason: "invalid",
      error: "Too big",
    });
    expect(taxExemptionCertificates.create).not.toHaveBeenCalled();
  });
});
