import type { CustomFieldDefinition } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type { ShopperFields } from "@/lib/custom-fields";

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: false, loading: false },
  register: vi.fn(),
  registerCompany: vi.fn(),
  getCompanyFields: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations:
    (namespace: string) => (key: string, values?: Record<string, unknown>) =>
      `${namespace}.${key}${values ? `:${Object.values(values).join(",")}` : ""}`,
}));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ ...mocks.auth, register: mocks.register, user: null }),
}));
vi.mock("@/lib/data/customer", () => ({ getRegistrationFields: vi.fn() }));
vi.mock("@/lib/data/companies", () => ({
  getCompanyFields: mocks.getCompanyFields,
  registerCompany: mocks.registerCompany,
}));
vi.mock("@/lib/data/email-confirmation", () => ({
  requestEmailConfirmation: vi.fn(),
}));
vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: ({
    onCheckedChange,
  }: {
    onCheckedChange: (checked: boolean) => void;
  }) => (
    <>
      <button type="button" onClick={() => onCheckedChange(true)}>
        agree
      </button>
      <button type="button" onClick={() => onCheckedChange(false)}>
        disagree
      </button>
    </>
  ),
}));

import { BusinessRegistration } from "../BusinessRegistration";

const NO_FIELDS: ShopperFields = { definitions: [], values: {}, failed: false };
const LOGIN = `/us/en/account?redirect=${encodeURIComponent("/us/en/account/company/register")}`;

function companyField(
  overrides: Partial<CustomFieldDefinition> = {},
): ShopperFields {
  return {
    ...NO_FIELDS,
    definitions: [
      {
        id: "cfdef_1",
        namespace: "company",
        key: "regions",
        full_key: "company.regions",
        label: "Regions",
        field_type: "choice",
        resource_type: "company",
        validations: {
          required: true,
          min: null,
          max: null,
          regex: null,
          multiple: true,
          choices: [{ value: "north", label: "North" }],
        },
        ...overrides,
      } as CustomFieldDefinition,
    ],
  };
}

function page(props: Partial<Parameters<typeof BusinessRegistration>[0]> = {}) {
  return (
    <BusinessRegistration
      basePath="/us/en"
      country="us"
      customerFields={NO_FIELDS}
      companyFields={NO_FIELDS}
      hasSession={false}
      unavailable={null}
      {...props}
    />
  );
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillIn() {
  type("register.firstName", "Hana");
  type("register.lastName", "Harbor");
  type("account.email", "hana@example.com");
  type("account.password", "secret123");
  type("register.confirmPassword", "secret123");
  type("company.register.name", " Harbor Ltd ");
  fireEvent.click(screen.getByRole("button", { name: "agree" }));
}

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const SUBMIT = "businessRegistration.submit";
const RETRY = "company.register.submit";

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  mocks.auth.isAuthenticated = false;
  mocks.auth.loading = false;
  mocks.register.mockImplementation(async () => {
    mocks.auth.isAuthenticated = true;
    return { success: true, user: { id: "cus_1" } };
  });
  mocks.registerCompany.mockResolvedValue({
    success: true,
    data: { id: "comp_1" },
  });
});

it("creates the account, then the company, and opens its page", async () => {
  render(page());
  fillIn();
  press(SUBMIT);

  await waitFor(() =>
    expect(mocks.router.push).toHaveBeenCalledExactlyOnceWith(
      "/us/en/account/company/comp_1",
    ),
  );
  const company = { name: "Harbor Ltd", customFields: [] };
  expect(mocks.register).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      email: "hana@example.com",
      terms_of_service: true,
    }),
    undefined,
    company,
  );
  expect(mocks.registerCompany).toHaveBeenCalledExactlyOnceWith(company);
  // The session it created must not send the buyer away meanwhile.
  expect(mocks.router.replace).not.toHaveBeenCalled();
});

// Next.js hides the page a buyer has left, and shows it again as it was.
it("starts over once the buyer has left for their company", async () => {
  const shown = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>{page({ hasSession: true })}</Activity>
  );
  const { rerender } = render(shown("visible"));
  fillIn();
  press(SUBMIT);
  await waitFor(() => expect(mocks.router.push).toHaveBeenCalledOnce());

  rerender(shown("hidden"));
  rerender(shown("visible"));
  await waitFor(() =>
    expect(mocks.router.replace).toHaveBeenCalledWith(
      "/us/en/account/company/register",
    ),
  );

  // Whoever uses the browser after they sign out gets an empty form.
  mocks.auth.isAuthenticated = false;
  rerender(shown("visible"));
  expect(screen.getByLabelText("account.password")).toHaveValue("");
  expect(screen.getByRole("button", { name: SUBMIT })).toBeEnabled();
});

it("creates no account while an answer about the company is missing", async () => {
  render(page({ companyFields: companyField() }));
  fillIn();
  press(SUBMIT);
  expect(await screen.findByText("customFields.required")).toBeInTheDocument();
  expect(mocks.register).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("checkbox", { name: "North" }));
  press(SUBMIT);
  await waitFor(() =>
    expect(mocks.registerCompany).toHaveBeenCalledWith({
      name: "Harbor Ltd",
      customFields: [{ key: "company.regions", value: ["north"] }],
    }),
  );
});

it("creates no account while the company fields are unknown", async () => {
  render(page({ companyFields: { ...NO_FIELDS, failed: true } }));
  fillIn();
  press(SUBMIT);
  // Beside the fields, and above the form.
  await waitFor(() =>
    expect(screen.getAllByText("customFields.loadFailed")).toHaveLength(2),
  );
  expect(mocks.register).not.toHaveBeenCalled();

  // Pressing again shows the message again, though it is the same one.
  vi.mocked(Element.prototype.scrollIntoView).mockClear();
  press(SUBMIT);
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
});

it("stays where the buyer is when they tick the policy box they missed", () => {
  render(page());
  fillIn();
  fireEvent.click(screen.getByRole("button", { name: "disagree" }));
  press(SUBMIT);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "account.policyConsentRequired",
  );

  vi.mocked(Element.prototype.scrollIntoView).mockClear();
  press("agree");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
});

it("retries only the company once the account exists, with what was typed", async () => {
  mocks.registerCompany.mockResolvedValueOnce({
    success: false,
    reason: "invalid",
    error: "Name is taken",
    fieldErrors: {},
    fieldsChanged: false,
  });
  const { rerender } = render(page());
  fillIn();
  press(SUBMIT);

  expect(
    await screen.findByText("businessRegistration.accountReadyTitle"),
  ).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Name is taken");
  expect(screen.queryByLabelText("account.password")).toBeNull();
  // The page is rendered again for the session the form created.
  rerender(page({ hasSession: true, unavailable: <p>closed</p> }));
  expect(screen.getByLabelText("company.register.name")).toHaveValue(
    " Harbor Ltd ",
  );

  type("company.register.name", "Harbor Shipping");
  fireEvent.click(await screen.findByRole("button", { name: RETRY }));
  await waitFor(() => expect(mocks.router.push).toHaveBeenCalledOnce());
  expect(mocks.registerCompany).toHaveBeenLastCalledWith({
    name: "Harbor Shipping",
    customFields: [],
  });
  expect(mocks.register).toHaveBeenCalledOnce();
  expect(mocks.router.replace).not.toHaveBeenCalled();
});

it("keeps the account when the company request never answers", async () => {
  mocks.registerCompany.mockRejectedValueOnce(new Error("offline"));
  render(page());
  fillIn();
  press(SUBMIT);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "company.refusals.error",
  );
  expect(await screen.findByRole("button", { name: RETRY })).toBeEnabled();
});

it("offers to sign in when the email is refused", async () => {
  mocks.register.mockResolvedValue({
    success: false,
    error: "Email has already been taken",
    emailRefused: true,
  });
  render(page());
  fillIn();
  press(SUBMIT);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Email has already been taken");
  expect(alert.querySelector("a")).toHaveAttribute("href", LOGIN);
  expect(mocks.registerCompany).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: SUBMIT })).toBeEnabled();
});

it.each([
  [true, "businessRegistration.companyKept"],
  [false, "businessRegistration.companyNotKept"],
])(
  "waits for a confirmed email where the store wants one (kept: %s)",
  async (companyKept, text) => {
    mocks.register.mockResolvedValue({
      success: true,
      confirmEmail: true,
      companyKept,
    });
    const { rerender } = render(page());
    fillIn();
    press(SUBMIT);

    expect(
      await screen.findByText(
        "businessRegistration.inbox:hana@example.com,Harbor Ltd",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "emailConfirmation.signIn" }),
    ).toHaveAttribute("href", LOGIN);
    expect(mocks.registerCompany).not.toHaveBeenCalled();

    // They signed in and came back.
    mocks.auth.isAuthenticated = true;
    rerender(page({ hasSession: true }));
    expect(mocks.router.replace).toHaveBeenCalledWith(
      "/us/en/account/company/register",
    );
  },
);

it("sends a signed-in customer to registering a company", () => {
  mocks.auth.isAuthenticated = true;
  render(page({ hasSession: true }));
  expect(mocks.router.replace).toHaveBeenCalledWith(
    "/us/en/account/company/register",
  );
  expect(screen.queryByRole("button", { name: SUBMIT })).toBeNull();
});

it("shows the form when the session has expired, and not before", () => {
  mocks.auth.loading = true;
  const { rerender } = render(page({ hasSession: true }));
  expect(screen.queryByRole("button", { name: SUBMIT })).toBeNull();
  mocks.auth.loading = false;
  rerender(page({ hasSession: true }));
  expect(screen.getByRole("button", { name: SUBMIT })).toBeInTheDocument();
});

it("says so while the store takes no registrations", () => {
  render(page({ unavailable: <p>closed</p> }));
  expect(screen.getByText("closed")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: SUBMIT })).toBeNull();
});

it("says what registering a company brings, until the account exists", async () => {
  mocks.registerCompany.mockRejectedValueOnce(new Error("offline"));
  render(page());
  expect(
    screen.getByRole("region", { name: "company.benefits.title" }),
  ).toBeInTheDocument();
  fillIn();
  press(SUBMIT);
  await screen.findByText("businessRegistration.accountReadyTitle");
  expect(
    screen.queryByRole("region", { name: "company.benefits.title" }),
  ).toBeNull();
});

it("starts over when the buyer leaves before the company is registered", async () => {
  let answer = (_result: unknown) => {};
  mocks.registerCompany.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const at = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>{page()}</Activity>
  );
  const { rerender } = render(at("visible"));
  fillIn();
  press(SUBMIT);
  await waitFor(() => expect(mocks.registerCompany).toHaveBeenCalledOnce());

  rerender(at("hidden"));
  answer({ success: true, data: { id: "comp_1" } });
  await waitFor(() => expect(mocks.router.push).toHaveBeenCalledOnce());

  // They have signed out by the time they come back.
  mocks.auth.isAuthenticated = false;
  rerender(at("visible"));
  expect(await screen.findByRole("button", { name: SUBMIT })).toBeEnabled();
  expect(screen.getByLabelText("account.password")).toHaveValue("");
});
