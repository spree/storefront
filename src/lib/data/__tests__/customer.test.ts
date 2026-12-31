import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  request: vi.fn(),
  customFieldDefinitions: { list: vi.fn() },
  auth: {
    login: vi.fn(),
    logout: vi.fn(),
  },
  customers: {
    create: vi.fn(),
  },
  companyInvitations: {
    accept: vi.fn(),
  },
  customer: {
    get: vi.fn(),
    update: vi.fn(),
  },
  carts: {
    associate: vi.fn(),
  },
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getLocaleOptions: async () => ({ locale: "en", country: "US" }),
  getBuyerIpOptions: async () => ({ buyerIp: "203.0.113.7" }),
  withAuthRefresh: vi.fn(
    async (fn: (options: { token: string }) => Promise<unknown>) => {
      return fn({ token: "jwt-token" });
    },
  ),
  ensureFreshSession: vi.fn().mockResolvedValue("valid"),
  isAuthError: (error: unknown) =>
    !!error &&
    typeof error === "object" &&
    "status" in error &&
    ((error as { status?: number }).status === 401 ||
      (error as { status?: number }).status === 403),
  getAccessToken: vi.fn().mockResolvedValue("jwt-token"),
  setAccessToken: vi.fn(),
  setBuyingCompany: vi.fn(),
  setBuyingNote: vi.fn(),
  clearAccessToken: vi.fn(),
  clearAuthCookies: vi.fn(),
  getRefreshToken: vi.fn().mockResolvedValue(undefined),
  setRefreshToken: vi.fn(),
  clearRefreshToken: vi.fn(),
  getCartToken: vi.fn().mockResolvedValue(undefined),
  getCartId: vi.fn().mockResolvedValue(undefined),
  clearCartCookies: vi.fn(),
  clearAllCartCookies: vi.fn(),
  renewSession: vi.fn(),
}));

vi.mock("@spree/sdk", () => ({
  SpreeError: class SpreeError extends Error {
    code: string;
    status: number;
    details?: Record<string, unknown[]>;
    constructor(
      response: {
        error: {
          code: string;
          message: string;
          details?: Record<string, unknown[]>;
        };
      },
      status: number,
    ) {
      super(response.error.message);
      this.code = response.error.code;
      this.status = status;
      this.details = response.error.details;
    }
  },
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

const companyAccess = vi.hoisted(() => ({
  noteBlockedCompanies: vi.fn(),
  renewAfterApproval: vi.fn(async () => false),
}));
vi.mock("@/lib/data/company-access", () => companyAccess);

const storefrontAccess = vi.hoisted(() => ({
  applyStorefrontAccessChange: vi.fn(async () => false),
  isSignInRequired: vi.fn(async () => false),
}));
vi.mock("@/lib/data/storefront-access", () => storefrontAccess);

import { SpreeError } from "@spree/sdk";
import {
  getCustomer,
  getProfileFields,
  getRegistrationFields,
  login,
  logout,
  register,
  syncSession,
  updateCustomer,
} from "@/lib/data/customer";
import {
  ensureFreshSession,
  getAccessToken,
  setAccessToken,
  setRefreshToken,
} from "@/lib/spree";

const mockUser = {
  id: "user-1",
  email: "test@example.com",
  first_name: "Test",
  last_name: "User",
};

describe("customer server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCustomer", () => {
    it("fetches current customer via SDK", async () => {
      mockClient.customer.get.mockResolvedValue(mockUser);

      const result = await getCustomer();

      expect(mockClient.customer.get).toHaveBeenCalledWith({
        token: "jwt-token",
      });
      expect(result).toBe(mockUser);
    });

    it("clears tokens on 401 auth failure", async () => {
      const { SpreeError } = await import("@spree/sdk");
      const { withAuthRefresh } = await import("@/lib/spree");
      (withAuthRefresh as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new SpreeError(
          { error: { code: "unauthorized", message: "Unauthorized" } },
          401,
        ),
      );

      const result = await getCustomer();

      expect(result).toBeNull();
      const { clearAuthCookies } = await import("@/lib/spree");
      expect(clearAuthCookies).toHaveBeenCalled();
    });

    it("does not clear tokens on transient errors", async () => {
      const { withAuthRefresh } = await import("@/lib/spree");
      (withAuthRefresh as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Network error"),
      );

      const result = await getCustomer();

      expect(result).toBeNull();
      const { clearAuthCookies } = await import("@/lib/spree");
      expect(clearAuthCookies).not.toHaveBeenCalled();
    });

    it("rethrows a prerender's abort instead of reading as a guest", async () => {
      const { withAuthRefresh, clearAuthCookies } = await import("@/lib/spree");
      const abort = Object.assign(new Error("prerender ended"), {
        digest: "HANGING_PROMISE_REJECTION",
      });
      (withAuthRefresh as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        abort,
      );

      await expect(getCustomer()).rejects.toBe(abort);
      expect(clearAuthCookies).not.toHaveBeenCalled();
    });
  });

  it("offers sign-up without the fields a closed store keeps from guests", async () => {
    // Asked before the read, and again once it was refused.
    vi.mocked(getAccessToken)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);
    storefrontAccess.isSignInRequired
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true);
    mockClient.customFieldDefinitions.list.mockRejectedValueOnce(
      new SpreeError(
        { error: { code: "authentication_required", message: "Sign in" } },
        401,
      ),
    );

    await expect(getRegistrationFields()).resolves.toEqual({
      definitions: [],
      values: {},
      failed: false,
    });
  });

  it("reads the fields as the customer in a store that requires sign-in", async () => {
    storefrontAccess.isSignInRequired.mockResolvedValueOnce(true);
    mockClient.customFieldDefinitions.list.mockResolvedValueOnce({ data: [] });

    await getProfileFields();

    expect(mockClient.customFieldDefinitions.list).toHaveBeenCalledWith(
      expect.anything(),
      { locale: "en", country: "US", token: "jwt-token" },
    );
  });

  it("reports fields it can't read for a session a closed store refuses", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    storefrontAccess.isSignInRequired.mockResolvedValueOnce(true);
    mockClient.customFieldDefinitions.list.mockRejectedValueOnce(
      new SpreeError(
        { error: { code: "authentication_required", message: "Sign in" } },
        401,
      ),
    );

    await expect(getProfileFields()).resolves.toMatchObject({ failed: true });
    storefrontAccess.isSignInRequired.mockReset().mockResolvedValue(false);
  });

  describe("syncSession", () => {
    it("re-renders a guest's page once the store opened or closed", async () => {
      vi.mocked(ensureFreshSession).mockResolvedValueOnce("anonymous");
      storefrontAccess.applyStorefrontAccessChange.mockResolvedValueOnce(true);

      await expect(syncSession()).resolves.toEqual({
        customer: null,
        refreshed: true,
      });
    });

    it("returns the customer without a refresh flag for a live session", async () => {
      const { ensureFreshSession } = await import("@/lib/spree");
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "valid",
      );
      mockClient.customer.get.mockResolvedValue(mockUser);

      const result = await syncSession();

      expect(result).toEqual({ customer: mockUser, refreshed: false });
    });

    it("flags a transparent refresh so the client can re-render", async () => {
      const { ensureFreshSession } = await import("@/lib/spree");
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "refreshed",
      );
      mockClient.customer.get.mockResolvedValue(mockUser);

      const result = await syncSession();

      expect(result).toEqual({ customer: mockUser, refreshed: true });
    });

    it("reports no customer for an expired session and skips the fetch", async () => {
      const { ensureFreshSession } = await import("@/lib/spree");
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "expired",
      );

      const result = await syncSession();

      expect(result).toEqual({ customer: null, refreshed: false });
      expect(mockClient.customer.get).not.toHaveBeenCalled();
    });

    it("reports no customer when anonymous", async () => {
      const { ensureFreshSession } = await import("@/lib/spree");
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "anonymous",
      );

      const result = await syncSession();

      expect(result).toEqual({ customer: null, refreshed: false });
      expect(mockClient.customer.get).not.toHaveBeenCalled();
    });

    // Catalog reads are cached for each JWT, so the page has to be read again.
    it("flags a company approved meanwhile so the client can re-render", async () => {
      mockClient.customer.get.mockResolvedValue(mockUser);
      companyAccess.renewAfterApproval.mockResolvedValueOnce(true);

      expect(await syncSession()).toMatchObject({
        customer: mockUser,
        refreshed: true,
      });
    });

    it("marks the session stale on a transient fetch failure, preserving it", async () => {
      const { ensureFreshSession, clearAuthCookies } = await import(
        "@/lib/spree"
      );
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "valid",
      );
      mockClient.customer.get.mockRejectedValueOnce(new Error("Network error"));

      const result = await syncSession();

      expect(result).toEqual({
        customer: null,
        refreshed: false,
        stale: true,
      });
      // A transient failure must not clear the session.
      expect(clearAuthCookies).not.toHaveBeenCalled();
    });

    it("preserves the session without fetching when the refresh is transiently stale", async () => {
      const { ensureFreshSession, clearAuthCookies } = await import(
        "@/lib/spree"
      );
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "stale",
      );

      const result = await syncSession();

      expect(result).toEqual({
        customer: null,
        refreshed: false,
        stale: true,
      });
      expect(mockClient.customer.get).not.toHaveBeenCalled();
      expect(clearAuthCookies).not.toHaveBeenCalled();
    });

    it("keeps the refresh signal when a rotation is followed by a transient fetch failure", async () => {
      const { ensureFreshSession } = await import("@/lib/spree");
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "refreshed",
      );
      mockClient.customer.get.mockRejectedValueOnce(new Error("Network error"));

      const result = await syncSession();

      expect(result).toEqual({
        customer: null,
        refreshed: true,
        stale: true,
      });
    });

    it("logs out (no stale flag) when the fetch returns an auth error", async () => {
      const { SpreeError } = await import("@spree/sdk");
      const { ensureFreshSession, clearAuthCookies } = await import(
        "@/lib/spree"
      );
      (ensureFreshSession as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        "valid",
      );
      mockClient.customer.get.mockRejectedValueOnce(
        new SpreeError(
          { error: { code: "unauthorized", message: "Unauthorized" } },
          401,
        ),
      );

      const result = await syncSession();

      expect(result).toEqual({ customer: null, refreshed: false });
      expect(clearAuthCookies).toHaveBeenCalled();
    });
  });

  describe("login", () => {
    it("logs in and returns user", async () => {
      mockClient.auth.login.mockResolvedValue({
        token: "jwt",
        refresh_token: "rt",
        user: mockUser,
      });

      const result = await login("test@example.com", "password123");

      expect(mockClient.auth.login).toHaveBeenCalledWith(
        { email: "test@example.com", password: "password123" },
        { buyerIp: "203.0.113.7" },
      );
      expect(result).toEqual({ success: true, user: mockUser });
    });

    it("tells an unconfirmed email from a wrong password", async () => {
      const refusal = (code: string, status: number) =>
        new SpreeError({ error: { code, message: code } }, status);
      mockClient.auth.login.mockRejectedValue(
        refusal("email_confirmation_required", 403),
      );
      expect(await login("test@example.com", "right")).toMatchObject({
        success: false,
        confirmEmail: true,
      });

      mockClient.auth.login.mockRejectedValue(
        refusal("authentication_failed", 401),
      );
      expect(await login("test@example.com", "wrong")).toEqual({
        success: false,
        error: "authentication_failed",
      });
      expect(setAccessToken).not.toHaveBeenCalled();
    });
  });

  describe("register", () => {
    it("signs nobody in while the store waits for a confirmed email", async () => {
      mockClient.customers.create.mockResolvedValue({
        token: null,
        refresh_token: null,
        user: mockUser,
      });

      expect(
        await register({
          email: "test@example.com",
          password: "pass",
          password_confirmation: "pass",
        }),
      ).toEqual({ success: true, confirmEmail: true });
      expect(setAccessToken).not.toHaveBeenCalled();
      expect(setRefreshToken).not.toHaveBeenCalled();
      // The guest keeps their cart until they sign in.
      expect(mockClient.carts.associate).not.toHaveBeenCalled();
    });

    it("registers the company with the account, signed in or not", async () => {
      const company = {
        name: "Harbor Ltd",
        customFields: [{ key: "company.size", value: "small" }],
      };
      const params = {
        email: "test@example.com",
        password: "pass",
        password_confirmation: "pass",
      };
      mockClient.customers.create.mockResolvedValueOnce({
        token: null,
        refresh_token: null,
        user: mockUser,
        company: { id: "comp_1" },
      });
      expect(await register(params, undefined, company)).toEqual({
        success: true,
        confirmEmail: true,
        company: { id: "comp_1" },
      });
      expect(mockClient.customers.create).toHaveBeenCalledWith(
        {
          ...params,
          company: { name: "Harbor Ltd", custom_fields: company.customFields },
        },
        expect.anything(),
      );
      expect(setAccessToken).not.toHaveBeenCalled();

      mockClient.customers.create.mockResolvedValueOnce({
        token: "jwt",
        refresh_token: "rt",
        user: mockUser,
        company: { id: "comp_2" },
      });
      expect(await register(params, undefined, company)).toEqual({
        success: true,
        user: mockUser,
        company: { id: "comp_2" },
      });
      expect(setAccessToken).toHaveBeenCalledWith("jwt");
    });

    it("tells the company's refused fields from the customer's", async () => {
      mockClient.customers.create.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "validation_error",
              message: "Invalid",
              details: {
                "custom_fields.customer.vat": ["is wrong"],
                "company.custom_fields.company.size": ["is not offered"],
                "company.custom_fields[0].key": ["is unknown"],
              },
            },
          },
          422,
        ),
      );
      expect(
        await register(
          {
            email: "test@example.com",
            password: "pass",
            password_confirmation: "pass",
          },
          undefined,
          {
            name: "Harbor Ltd",
            customFields: [{ key: "company.gone", value: "x" }],
          },
        ),
      ).toMatchObject({
        success: false,
        fieldErrors: { "customer.vat": ["is wrong"] },
        fieldsChanged: false,
        companyErrors: {
          fieldErrors: {
            "company.size": ["is not offered"],
            "company.gone": ["is unknown"],
          },
          fieldsChanged: true,
        },
      });
    });

    it("says when the refusal is about the email", async () => {
      mockClient.customers.create.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "validation_error",
              message: "Email has already been taken",
              details: { email: ["has already been taken"] },
            },
          },
          422,
        ),
      );

      expect(
        await register({
          email: "test@example.com",
          password: "pass",
          password_confirmation: "pass",
        }),
      ).toMatchObject({ success: false, emailRefused: true });
    });

    it("creates account and returns user", async () => {
      mockClient.customers.create.mockResolvedValue({
        token: "jwt",
        refresh_token: "rt",
        user: mockUser,
      });

      const result = await register({
        email: "test@example.com",
        password: "pass",
        password_confirmation: "pass",
        first_name: "Test",
        last_name: "User",
      });

      expect(mockClient.customers.create).toHaveBeenCalledWith(
        {
          email: "test@example.com",
          password: "pass",
          password_confirmation: "pass",
          first_name: "Test",
          last_name: "User",
        },
        { buyerIp: "203.0.113.7", locale: "en" },
      );
      expect(result).toEqual({ success: true, user: mockUser });
    });

    it("sends terms_of_service so Spree records the consent", async () => {
      mockClient.customers.create.mockResolvedValue({
        token: "jwt",
        refresh_token: "rt",
        user: mockUser,
      });

      await register({
        email: "test@example.com",
        password: "pass",
        password_confirmation: "pass",
        terms_of_service: true,
      });

      expect(mockClient.customers.create).toHaveBeenCalledWith(
        expect.objectContaining({ terms_of_service: true }),
        { buyerIp: "203.0.113.7", locale: "en" },
      );
    });
  });

  describe("register through a company invitation", () => {
    const params = {
      email: "test@example.com",
      password: "pass",
      password_confirmation: "pass",
      terms_of_service: true,
    };

    it("creates the account and joins in one request, and signs in", async () => {
      mockClient.companyInvitations.accept.mockResolvedValue({
        id: "cmem_1",
        token: "jwt",
        refresh_token: "rt",
        user: mockUser,
      });

      expect(await register(params, "a/b")).toEqual({
        success: true,
        user: mockUser,
      });
      // The account gets the email the invitation names.
      const { email: _email, ...sent } = params;
      expect(mockClient.companyInvitations.accept).toHaveBeenCalledWith(
        "a%2Fb",
        sent,
        { buyerIp: "203.0.113.7", locale: "en" },
      );
      expect(mockClient.customers.create).not.toHaveBeenCalled();
      expect(setAccessToken).toHaveBeenCalledWith("jwt");
      expect(setRefreshToken).toHaveBeenCalledWith("rt");
    });

    it("signs nobody in when the invitation is refused", async () => {
      mockClient.companyInvitations.accept.mockRejectedValue(
        new Error("This invitation has expired"),
      );

      expect(await register(params, "t")).toMatchObject({
        success: false,
        error: "This invitation has expired",
      });
      expect(setAccessToken).not.toHaveBeenCalled();
    });
  });

  describe("customer fields", () => {
    const nickname = {
      id: "cfdef_1",
      full_key: "profile.nickname",
      label: "Nickname",
      field_type: "short_text",
      validations: { required: true },
    };

    it("lists the fields of every page that a form can show", async () => {
      mockClient.customFieldDefinitions.list
        .mockResolvedValueOnce({ data: [nickname], meta: { pages: 2 } })
        .mockResolvedValueOnce({
          data: [{ ...nickname, id: "cfdef_2", field_type: "json" }],
          meta: { pages: 2 },
        });

      expect(await getRegistrationFields()).toEqual({
        definitions: [nickname],
        values: {},
        failed: false,
      });
      expect(mockClient.customFieldDefinitions.list).toHaveBeenLastCalledWith(
        { resource_type_eq: "customer", limit: 100, page: 2 },
        { locale: "en", country: "US" },
      );
    });

    it("reads the saved values for the profile", async () => {
      mockClient.customFieldDefinitions.list.mockResolvedValue({
        data: [nickname],
        meta: { pages: 1 },
      });
      mockClient.request.mockResolvedValue({
        id: "cus_1",
        custom_fields: [
          { key: "profile.nickname", value: "Jo" },
          { key: "profile.staff_note", value: "x" },
        ],
      });

      expect(await getProfileFields()).toEqual({
        definitions: [nickname],
        values: { "profile.nickname": "Jo" },
        customerId: "cus_1",
        failed: false,
      });
      expect(mockClient.request).toHaveBeenCalledWith("GET", "/customers/me", {
        token: "jwt-token",
        params: { expand: "custom_fields" },
      });
    });

    it("does not read the customer for a store that asks for nothing", async () => {
      mockClient.customFieldDefinitions.list.mockResolvedValue({
        data: [],
        meta: { pages: 1 },
      });

      expect((await getProfileFields()).definitions).toEqual([]);
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it("says so when the fields or their values cannot be read", async () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const failed = { definitions: [], values: {}, failed: true };
      mockClient.customFieldDefinitions.list.mockRejectedValueOnce(
        new Error("down"),
      );
      expect(await getRegistrationFields()).toEqual(failed);

      mockClient.customFieldDefinitions.list.mockResolvedValue({
        data: [nickname],
        meta: { pages: 1 },
      });
      mockClient.request.mockRejectedValue(new Error("down"));
      expect(await getProfileFields()).toEqual(failed);
      log.mockRestore();
    });

    it("names each refused field of a registration and an update", async () => {
      const refusal = new SpreeError(
        {
          error: {
            code: "validation_error",
            message: "Nickname can't be blank",
            details: { "custom_fields.profile.nickname": ["can't be blank"] },
          },
        } as ConstructorParameters<typeof SpreeError>[0],
        422,
      );
      const expected = {
        success: false,
        error: "Nickname can't be blank",
        fieldErrors: { "profile.nickname": ["can't be blank"] },
        fieldsChanged: false,
      };
      mockClient.customers.create.mockRejectedValue(refusal);
      mockClient.customer.update.mockRejectedValue(refusal);

      expect(
        await register({
          email: "test@example.com",
          password: "pass",
          password_confirmation: "pass",
        }),
      ).toEqual(expected);
      expect(
        await updateCustomer({
          custom_fields: [{ key: "profile.nickname", value: "" }],
        }),
      ).toEqual({ ...expected, passwordRefused: false });
    });
  });

  describe("logout", () => {
    it("clears cookies", async () => {
      await logout();

      const { clearAccessToken, clearRefreshToken, clearAllCartCookies } =
        await import("@/lib/spree");
      expect(clearAccessToken).toHaveBeenCalled();
      expect(clearRefreshToken).toHaveBeenCalled();
      expect(clearAllCartCookies).toHaveBeenCalled();
    });

    it("invalidates cart and checkout caches", async () => {
      const { updateTag } = await import("next/cache");
      await logout();

      // A cart-only clear would leave the previous
      // buyer's checkout (address/delivery) state cached after logout.
      expect(updateTag).toHaveBeenCalledWith("cart");
      expect(updateTag).toHaveBeenCalledWith("checkout");
    });
  });

  describe("updateCustomer", () => {
    it("returns success with customer", async () => {
      mockClient.customer.update.mockResolvedValue(mockUser);

      const result = await updateCustomer({ first_name: "Updated" });

      expect(mockClient.customer.update).toHaveBeenCalledWith(
        { first_name: "Updated" },
        { token: "jwt-token", locale: "en" },
      );
      expect(result).toEqual({
        success: true,
        customer: mockUser,
        confirmEmail: false,
      });
      expect(companyAccess.noteBlockedCompanies).not.toHaveBeenCalled();
    });

    it("forwards current_password when changing email", async () => {
      mockClient.customer.update.mockResolvedValue(mockUser);
      // They registered a company, which now waits for the new address.
      companyAccess.noteBlockedCompanies.mockResolvedValue(true);

      const result = await updateCustomer({
        email: "new@example.com",
        current_password: "secret",
      });

      expect(mockClient.customer.update).toHaveBeenCalledWith(
        { email: "new@example.com", current_password: "secret" },
        { token: "jwt-token", locale: "en" },
      );
      expect(result).toEqual({
        success: true,
        customer: mockUser,
        confirmEmail: true,
      });
    });

    it("returns error on failure", async () => {
      mockClient.customer.update.mockRejectedValue(new Error("Email taken"));

      const result = await updateCustomer({ email: "taken@example.com" });

      expect(result).toEqual({
        success: false,
        error: "Email taken",
        passwordRefused: false,
        fieldErrors: {},
        fieldsChanged: false,
      });
    });

    it("surfaces invalid current password error", async () => {
      mockClient.customer.update.mockRejectedValue(
        new SpreeError(
          {
            error: {
              code: "current_password_invalid",
              message: "Aktuelles Passwort ist ungültig oder fehlt",
            },
          },
          422,
        ),
      );

      const result = await updateCustomer({
        email: "new@example.com",
        current_password: "wrong",
      });

      expect(result).toEqual({
        success: false,
        error: "Aktuelles Passwort ist ungültig oder fehlt",
        passwordRefused: true,
        fieldErrors: {},
        fieldsChanged: false,
      });
    });

    it("returns fallback message for non-Error throws", async () => {
      mockClient.customer.update.mockRejectedValue("unexpected");

      const result = await updateCustomer({ first_name: "Test" });

      expect(result).toEqual({
        success: false,
        error: "Update failed",
        passwordRefused: false,
        fieldErrors: {},
        fieldsChanged: false,
      });
    });
  });
});
