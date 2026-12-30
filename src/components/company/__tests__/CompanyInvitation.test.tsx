import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopperFields } from "@/lib/custom-fields";
import type { CompanyInvitationLookup } from "@/lib/data/companies";

const mocks = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  accept: vi.fn(),
  requestEmailConfirmation: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mocks.user,
    loading: false,
    register: mocks.register,
    login: mocks.login,
    logout: mocks.logout,
  }),
}));
vi.mock("@/lib/data/companies", () => ({
  acceptCompanyInvitation: mocks.accept,
}));
vi.mock("@/lib/data/customer", () => ({ getRegistrationFields: vi.fn() }));
vi.mock("@/lib/data/email-confirmation", () => ({
  requestEmailConfirmation: mocks.requestEmailConfirmation,
}));

import { CompanyInvitation } from "../CompanyInvitation";

const role = { id: "crole_1", name: "buyer", permissions: [] };
const FOUND: CompanyInvitationLookup = {
  found: true,
  invitation: {
    id: "cinv_1",
    email: "ada@example.com",
    expires_at: null,
    company_id: "comp_1",
    role_id: role.id,
    role,
    status: "pending",
    company: {
      id: "comp_1",
      name: "Acme",
      kind: "company",
      status: "active",
      po_number_required: false,
      parent_id: null,
      ancestors: [],
    },
  },
};
const FIELDS: ShopperFields = {
  definitions: [
    {
      id: "cfdef_code",
      namespace: "profile",
      key: "code",
      full_key: "profile.code",
      label: "Member code",
      field_type: "short_text",
      resource_type: "customer",
      validations: {
        required: true,
        min: null,
        max: null,
        regex: null,
        multiple: false,
        choices: [],
      },
    },
  ],
  values: {},
  failed: false,
};

const page = (lookup: CompanyInvitationLookup) => (
  <CompanyInvitation
    token="secret"
    lookup={lookup}
    country="us"
    customFields={FIELDS}
  />
);
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = null;
  mocks.accept.mockResolvedValue({
    success: true,
    data: { company_id: "comp_1" },
  });
});

describe("CompanyInvitation", () => {
  it("registers a new person with the store's fields, then joins", async () => {
    mocks.register.mockResolvedValue({ success: true });
    render(page(FOUND));

    expect(screen.getByLabelText("email")).toHaveValue("ada@example.com");
    expect(screen.getByLabelText("email")).toHaveAttribute("readonly");
    type("firstName", "Ada");
    type("lastName", "Lovelace");
    type("password", "secret123");
    type("confirmPassword", "secret123");
    type(/Member code/, "AB-1");
    fireEvent.click(screen.getByRole("checkbox"));
    press("createAccount");

    await screen.findByRole("heading", { name: "joined:Acme" });
    expect(mocks.register).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "ada@example.com",
        terms_of_service: true,
        custom_fields: [expect.objectContaining({ value: "AB-1" })],
      }),
      "secret",
    );
    // Registering with the token has joined them already.
    expect(mocks.accept).not.toHaveBeenCalled();
  });

  it("joins nobody when registration is refused", async () => {
    mocks.register.mockResolvedValue({ success: false, error: "Taken" });
    render(page(FOUND));
    type("firstName", "Ada");
    type("lastName", "Lovelace");
    type("password", "secret123");
    type("confirmPassword", "secret123");
    type(/Member code/, "AB-1");
    fireEvent.click(screen.getByRole("checkbox"));
    press("createAccount");

    expect(await screen.findByText("Taken")).toBeInTheDocument();
    expect(mocks.accept).not.toHaveBeenCalled();
  });

  it("signs in someone who has an account, then joins", async () => {
    mocks.login.mockResolvedValue({ success: true });
    render(page(FOUND));

    press("signIn");
    type("password", "secret123");
    press("signIn");

    await screen.findByRole("heading", { name: "joined:Acme" });
    expect(mocks.login).toHaveBeenCalledWith("ada@example.com", "secret123");
  });

  it("offers the link again to someone who has to confirm their email first", async () => {
    mocks.login.mockResolvedValue({
      success: false,
      error: "from Spree",
      confirmEmail: true,
    });
    mocks.requestEmailConfirmation.mockResolvedValue({ success: true });
    render(page(FOUND));

    press("signIn");
    type("password", "secret123");
    press("signIn");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "signInRefused:ada@example.com",
    );
    press("resend");
    expect(
      await screen.findByText("requested:ada@example.com"),
    ).toBeInTheDocument();
    expect(mocks.accept).not.toHaveBeenCalled();
  });

  it("waits for the person invited to accept", async () => {
    mocks.user = { id: "cust_1", email: "Ada@example.com" };
    const { rerender } = render(page(FOUND));

    expect(mocks.accept).not.toHaveBeenCalled();
    press("accept");
    await screen.findByRole("heading", { name: "joined:Acme" });

    // The token is spent now, and the page still says they joined.
    rerender(page({ found: false, reason: "accepted" }));
    expect(
      screen.getByRole("heading", { name: "joined:Acme" }),
    ).toBeInTheDocument();
  });

  it("shows why joining was refused and lets them try again", async () => {
    mocks.user = { id: "cust_1", email: "ada@example.com" };
    mocks.accept.mockResolvedValue({
      success: false,
      reason: "invalid",
      error: "The inviter can no longer give this role",
    });
    render(page(FOUND));
    press("accept");

    expect(
      await screen.findByText("The inviter can no longer give this role"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "accept" })).toBeEnabled();
  });

  it("offers someone else only to sign out", async () => {
    mocks.user = { id: "cust_2", email: "ben@example.com" };
    mocks.logout.mockResolvedValue(undefined);
    render(page(FOUND));

    expect(
      screen.getByText(
        "wrongAccountDescription:ada@example.com,ben@example.com",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "accept" })).toBeNull();
    press("switchAccount");
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
  });

  it.each(["accepted", "expired", "revoked", "invalid"] as const)(
    "says why a link that is %s no longer works",
    (reason) => {
      render(page({ found: false, reason }));
      expect(screen.getByRole("heading")).toHaveTextContent(`${reason}.title`);
      expect(screen.queryByRole("button", { name: "retry" })).toBeNull();
    },
  );

  it("offers a retry when the invitation couldn't be checked", () => {
    render(page({ found: false, reason: "error" }));
    expect(screen.getByRole("button", { name: "retry" })).toBeInTheDocument();
  });
});
