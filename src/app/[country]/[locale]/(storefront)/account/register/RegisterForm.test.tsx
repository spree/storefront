import type { CustomFieldDefinition } from "@spree/sdk";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopperFields } from "@/lib/custom-fields";

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
  getRegistrationFields: vi.fn(),
  requestEmailConfirmation: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    register: mocks.register,
    isAuthenticated: false,
    loading: false,
  }),
}));

vi.mock("@/lib/data/customer", () => ({
  getRegistrationFields: mocks.getRegistrationFields,
}));

vi.mock("@/lib/data/email-confirmation", () => ({
  requestEmailConfirmation: mocks.requestEmailConfirmation,
}));

import { RegisterForm } from "./RegisterForm";

const NO_FIELDS: ShopperFields = { definitions: [], values: {}, failed: false };

function field(
  key: string,
  label: string,
  overrides: Partial<CustomFieldDefinition> = {},
): CustomFieldDefinition {
  return {
    id: `cfdef_${key}`,
    namespace: "profile",
    key,
    full_key: `profile.${key}`,
    label,
    field_type: "short_text",
    resource_type: "customer",
    validations: {
      required: false,
      min: null,
      max: null,
      regex: null,
      multiple: false,
      choices: [],
    },
    ...overrides,
  };
}

function renderForm(
  customFields: ShopperFields = NO_FIELDS,
  companyRegistration = false,
) {
  render(
    <RegisterForm
      country="us"
      customFields={customFields}
      companyRegistration={companyRegistration}
    />,
  );
}

function fillForm() {
  fireEvent.change(screen.getByLabelText("firstName"), {
    target: { value: "Jane" },
  });
  fireEvent.change(screen.getByLabelText("lastName"), {
    target: { value: "Doe" },
  });
  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "jane@example.com" },
  });
  fireEvent.change(screen.getByLabelText("password"), {
    target: { value: "secret123" },
  });
  fireEvent.change(screen.getByLabelText("confirmPassword"), {
    target: { value: "secret123" },
  });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "createAccount" }));
}

describe("RegisterForm for a business", () => {
  it("leads to registering a company only where the store takes it", () => {
    renderForm();
    expect(
      screen.queryByRole("link", { name: "companyPromptLink" }),
    ).toBeNull();
    cleanup();

    renderForm(NO_FIELDS, true);
    expect(
      screen
        .getByRole("link", { name: "companyPromptLink" })
        .getAttribute("href"),
    ).toContain(encodeURIComponent("/account/company/register"));
  });
});

describe("RegisterForm", () => {
  const originalScrollIntoView = Element.prototype.scrollIntoView;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.register.mockResolvedValue({ success: true });
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
  });

  it("does not create the account until the policy box is ticked", async () => {
    renderForm();
    fillForm();
    submit();

    expect(
      await screen.findByText("policyConsentRequired"),
    ).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("sends terms_of_service when the policy box is ticked", async () => {
    renderForm();
    fillForm();
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    await waitFor(() => expect(mocks.register).toHaveBeenCalledOnce());
    expect(mocks.register).toHaveBeenCalledWith(
      {
        email: "jane@example.com",
        password: "secret123",
        password_confirmation: "secret123",
        first_name: "Jane",
        last_name: "Doe",
        terms_of_service: true,
      },
      undefined,
    );
  });

  it("sends only the customer fields that were filled in", async () => {
    renderForm({
      ...NO_FIELDS,
      definitions: [field("nickname", "Nickname"), field("team", "Team")],
    });
    fillForm();
    fireEvent.change(screen.getByLabelText(/^optionalField:Nickname/), {
      target: { value: "Jo" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    await waitFor(() => expect(mocks.register).toHaveBeenCalledOnce());
    expect(mocks.register).toHaveBeenCalledWith(
      expect.objectContaining({
        custom_fields: [{ key: "profile.nickname", value: "Jo" }],
      }),
      undefined,
    );
  });

  it("shows what the store refused beside its field until it changes", async () => {
    mocks.register.mockResolvedValue({
      success: false,
      error: "Nickname is taken",
      fieldErrors: { "profile.nickname": ["is taken"] },
      fieldsChanged: false,
    });
    renderForm({ ...NO_FIELDS, definitions: [field("nickname", "Nickname")] });
    fillForm();
    const nickname = screen.getByLabelText(/^optionalField:Nickname/);
    fireEvent.change(nickname, { target: { value: "Jo" } });
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    await waitFor(() =>
      expect(nickname).toHaveAccessibleDescription("is taken"),
    );
    expect(screen.getByText("Nickname is taken")).toBeInTheDocument();
    expect(mocks.getRegistrationFields).not.toHaveBeenCalled();
    fireEvent.change(nickname, { target: { value: "Joe" } });
    expect(nickname).not.toHaveAttribute("aria-invalid");
  });

  it("asks for a required field the store added since the page was read", async () => {
    mocks.register.mockResolvedValue({
      success: false,
      error: "Team can't be blank",
      fieldErrors: { "profile.team": ["can't be blank"] },
      fieldsChanged: false,
    });
    mocks.getRegistrationFields.mockResolvedValue({
      ...NO_FIELDS,
      definitions: [field("team", "Team")],
    });
    renderForm();
    fillForm();
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    expect(
      await screen.findByLabelText(/^optionalField:Team/),
    ).toHaveAccessibleDescription("can't be blank");
  });

  it("offers to read the fields again when they could not be", async () => {
    mocks.getRegistrationFields.mockResolvedValue({
      ...NO_FIELDS,
      definitions: [field("team", "Team")],
    });
    renderForm({ ...NO_FIELDS, failed: true });
    expect(screen.getByText("loadFailed")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "tryAgain" }));

    expect(
      await screen.findByLabelText(/^optionalField:Team/),
    ).toBeInTheDocument();
    expect(screen.queryByText("loadFailed")).toBeNull();
  });

  it("does not create the account while a date has no time", async () => {
    renderForm({
      definitions: [
        field("call_at", "Call me at", { field_type: "date_time" }),
      ],
      values: {},
      failed: false,
    });
    fillForm();
    fireEvent.click(screen.getByRole("checkbox"));
    const date = await screen.findByRole("textbox", { name: /Call me at/ });
    fireEvent.change(date, { target: { value: "06/15/2030" } });
    fireEvent.blur(date);
    submit();

    expect(await screen.findByText("invalidDateTime")).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("keeps the form when reading the fields again fails", async () => {
    mocks.getRegistrationFields.mockRejectedValue(new Error("offline"));
    renderForm({ ...NO_FIELDS, failed: true });
    fillForm();
    const retry = screen.getByRole("button", { name: "tryAgain" });
    fireEvent.click(retry);

    await waitFor(() =>
      expect(mocks.getRegistrationFields).toHaveBeenCalledOnce(),
    );
    await waitFor(() => expect(retry).toBeEnabled());
    expect(screen.getByText("loadFailed")).toBeInTheDocument();
    expect(screen.getByLabelText("email")).toHaveValue("jane@example.com");
  });

  it("sends a required checkbox left unticked as no", async () => {
    const required = {
      ...field("vip", "VIP").validations,
      required: true,
    };
    renderForm({
      ...NO_FIELDS,
      definitions: [
        field("vip", "VIP", { field_type: "boolean", validations: required }),
        field("sms", "SMS", { field_type: "boolean" }),
      ],
    });
    fillForm();
    fireEvent.click(
      screen.getByRole("checkbox", { name: /policy|terms|agree/i }),
    );
    submit();

    await waitFor(() => expect(mocks.register).toHaveBeenCalledOnce());
    expect(mocks.register).toHaveBeenCalledWith(
      expect.objectContaining({
        custom_fields: [{ key: "profile.vip", value: false }],
      }),
      undefined,
    );
  });

  it("says in the shopper's language that a date is not valid", async () => {
    renderForm({
      ...NO_FIELDS,
      definitions: [field("birthday", "Birthday", { field_type: "date" })],
    });
    fillForm();
    fireEvent.click(screen.getByRole("checkbox"));
    const date = await screen.findByRole("textbox", { name: /Birthday/ });
    fireEvent.change(date, { target: { value: "not a date" } });
    fireEvent.blur(date);
    submit();

    expect(await screen.findByText("invalidDate")).toBeInTheDocument();
    expect(date).toHaveFocus();
    expect(mocks.register).not.toHaveBeenCalled();
  });
});

it("asks a new customer to confirm their email where the store requires it", async () => {
  mocks.register.mockResolvedValue({ success: true, confirmEmail: true });
  mocks.requestEmailConfirmation.mockResolvedValue({ success: true });
  renderForm();
  fillForm();
  fireEvent.click(screen.getByRole("checkbox"));
  submit();

  expect(
    await screen.findByText("signedUpDescription:jane@example.com"),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "signIn" })).toBeInTheDocument();

  // Nobody is signed in, so the address comes from the form.
  fireEvent.click(screen.getByRole("button", { name: "resend" }));
  await waitFor(() =>
    expect(mocks.requestEmailConfirmation).toHaveBeenCalledWith(
      "jane@example.com",
    ),
  );
});
