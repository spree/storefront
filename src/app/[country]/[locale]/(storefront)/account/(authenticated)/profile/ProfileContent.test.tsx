import type { CustomFieldDefinition } from "@spree/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopperFields } from "@/lib/custom-fields";

const mocks = vi.hoisted(() => ({
  updateCustomer: vi.fn(),
  getProfileFields: vi.fn(),
  getCustomer: vi.fn(),
  refreshUser: vi.fn(),
  user: {
    id: "cus_1",
    email: "jane@example.com",
    first_name: "Jane",
    last_name: "Doe",
  },
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mocks.user, refreshUser: mocks.refreshUser }),
}));
vi.mock("@/lib/data/customer", () => ({
  updateCustomer: mocks.updateCustomer,
  getProfileFields: mocks.getProfileFields,
  getCustomer: mocks.getCustomer,
}));

import { ProfileContent } from "./ProfileContent";

const nickname: CustomFieldDefinition = {
  id: "cfdef_nickname",
  namespace: "profile",
  key: "nickname",
  full_key: "profile.nickname",
  label: "Nickname",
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
};
const team = {
  ...nickname,
  id: "cfdef_team",
  key: "team",
  full_key: "profile.team",
  label: "Team",
};
const fields: ShopperFields = {
  definitions: [nickname, team],
  values: { "profile.nickname": "Jo", "profile.team": "Red" },
  failed: false,
};

const save = () => screen.getByRole("button", { name: "saveChanges" });
const input = (label: string) =>
  screen.getByLabelText(`optionalField:${label}`);

describe("ProfileContent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateCustomer.mockResolvedValue({ success: true });
  });

  it("saves only the customer fields that changed", async () => {
    render(<ProfileContent country="us" customFields={fields} />);
    expect(input("Nickname")).toHaveValue("Jo");
    expect(save()).toBeDisabled();

    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());

    await waitFor(() => expect(mocks.updateCustomer).toHaveBeenCalledOnce());
    expect(mocks.updateCustomer).toHaveBeenCalledWith({
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
      custom_fields: [{ key: "profile.nickname", value: "Joe" }],
    });
    await waitFor(() => expect(input("Nickname")).toBeEnabled());
    expect(input("Nickname")).toHaveValue("Joe");
    expect(save()).toBeDisabled();
  });

  it("sends a blank to clear a field", async () => {
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(input("Team"), { target: { value: "" } });
    fireEvent.click(save());

    await waitFor(() =>
      expect(mocks.updateCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          custom_fields: [{ key: "profile.team", value: "" }],
        }),
      ),
    );
  });

  it("shows a refused value beside its field and keeps it", async () => {
    mocks.updateCustomer.mockResolvedValue({
      success: false,
      error: "Nickname is taken",
      fieldErrors: { "profile.nickname": ["is taken"] },
      fieldsChanged: false,
    });
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());

    await waitFor(() =>
      expect(input("Nickname")).toHaveAccessibleDescription("is taken"),
    );
    expect(input("Nickname")).toHaveValue("Joe");
    expect(save()).toBeEnabled();
  });

  it("takes the fields of a later server render, keeping what was typed", () => {
    const { rerender } = render(
      <ProfileContent
        country="us"
        customFields={{ definitions: [], values: {}, failed: true }}
      />,
    );
    expect(screen.getByText("loadFailed")).toBeInTheDocument();

    rerender(<ProfileContent country="us" customFields={fields} />);
    expect(screen.queryByText("loadFailed")).toBeNull();
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });

    rerender(
      <ProfileContent
        country="us"
        customFields={{
          ...fields,
          values: { ...fields.values, "profile.team": "Blue" },
        }}
      />,
    );
    expect(input("Nickname")).toHaveValue("Joe");
    expect(input("Team")).toHaveValue("Blue");
  });

  it("does not show the values of a customer signed out in another tab", async () => {
    mocks.getProfileFields.mockResolvedValue({
      ...fields,
      values: { "profile.nickname": "Jane" },
      customerId: "cus_1",
    });
    render(
      <ProfileContent
        country="us"
        customFields={{ ...fields, customerId: "cus_2" }}
      />,
    );
    expect(screen.queryByDisplayValue("Jo")).toBeNull();
    await waitFor(() => expect(input("Nickname")).toHaveValue("Jane"));
  });

  it("reads the fields again by itself after an expired session", async () => {
    const expired = { definitions: [], values: {}, failed: true, stale: true };
    mocks.getProfileFields.mockResolvedValueOnce(fields);
    const { unmount } = render(
      <ProfileContent country="us" customFields={expired} />,
    );
    expect(screen.queryByText("loadFailed")).toBeNull();
    await waitFor(() => expect(input("Nickname")).toHaveValue("Jo"));
    unmount();

    mocks.getProfileFields.mockResolvedValueOnce(expired);
    render(<ProfileContent country="us" customFields={expired} />);
    expect(await screen.findByText("loadFailed")).toBeInTheDocument();
    expect(mocks.getProfileFields).toHaveBeenCalledTimes(2);
  });

  it("drops a saved choice the store no longer offers from what it sends", async () => {
    const colors: CustomFieldDefinition = {
      ...nickname,
      id: "cfdef_colors",
      key: "colors",
      full_key: "profile.colors",
      label: "Colors",
      field_type: "choice",
      validations: {
        ...nickname.validations,
        multiple: true,
        choices: [
          { value: "blue", label: "Blue" },
          { value: "green", label: "Green" },
        ],
      },
    };
    render(
      <ProfileContent
        country="us"
        customFields={{
          definitions: [colors],
          values: { "profile.colors": ["red", "blue"] },
          failed: false,
        }}
      />,
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Green" }));
    fireEvent.click(save());

    await waitFor(() =>
      expect(mocks.updateCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          custom_fields: [{ key: "profile.colors", value: ["blue", "green"] }],
        }),
      ),
    );
  });

  it("shows a refused password beside its field in any language", async () => {
    mocks.updateCustomer.mockResolvedValue({
      success: false,
      error: "Aktuelles Passwort ist ungültig oder fehlt",
      passwordRefused: true,
      fieldErrors: {},
      fieldsChanged: false,
    });
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(screen.getByLabelText("emailAddress"), {
      target: { value: "new@example.com" },
    });
    const password = screen.getByLabelText("currentPassword");
    fireEvent.change(password, { target: { value: "wrong" } });
    fireEvent.click(save());

    await waitFor(() =>
      expect(password).toHaveAccessibleDescription(/Aktuelles Passwort/),
    );
  });

  const terms: CustomFieldDefinition = {
    ...nickname,
    id: "cfdef_terms",
    full_key: "profile.member",
    label: "Member",
    field_type: "boolean",
    validations: { ...nickname.validations, required: true },
  };

  it("saves an untouched required checkbox as no, once", async () => {
    render(
      <ProfileContent
        country="us"
        customFields={{ definitions: [terms], values: {}, failed: false }}
      />,
    );
    expect(save()).toBeEnabled();
    fireEvent.click(save());

    await waitFor(() =>
      expect(mocks.updateCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          custom_fields: [{ key: "profile.member", value: false }],
        }),
      ),
    );
    await waitFor(() => expect(mocks.refreshUser).toHaveBeenCalled());
    await waitFor(() => expect(save()).toBeDisabled());
  });

  it("does not send a picked choice the store has since removed", async () => {
    const colors = (...values: string[]): ShopperFields => ({
      definitions: [
        {
          ...nickname,
          id: "cfdef_colors",
          full_key: "profile.colors",
          label: "Colors",
          field_type: "choice",
          validations: {
            ...nickname.validations,
            multiple: true,
            choices: values.map((value) => ({ value, label: value })),
          },
        },
      ],
      values: {},
      failed: false,
    });
    const { rerender } = render(
      <ProfileContent country="us" customFields={colors("red", "blue")} />,
    );
    fireEvent.click(screen.getByLabelText("red"));
    fireEvent.click(screen.getByLabelText("blue"));
    rerender(<ProfileContent country="us" customFields={colors("red")} />);
    fireEvent.click(save());

    await waitFor(() =>
      expect(mocks.updateCustomer).toHaveBeenCalledWith(
        expect.objectContaining({
          custom_fields: [{ key: "profile.colors", value: ["red"] }],
        }),
      ),
    );
  });

  it("starts over instead of taking another customer's fields", async () => {
    mocks.updateCustomer.mockResolvedValue({
      success: false,
      error: "Unknown field",
      fieldErrors: {},
      fieldsChanged: true,
    });
    mocks.getProfileFields.mockResolvedValue({
      ...fields,
      values: { "profile.team": "Green" },
      customerId: "cus_2",
    });
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());

    await waitFor(() => expect(mocks.refreshUser).toHaveBeenCalledOnce());
    expect(input("Team")).toHaveValue("Red");

    // The session could not be read again, so the form is still here. It must
    // not save what the last customer typed as the new one.
    mocks.getCustomer.mockResolvedValue({ id: "cus_2" });
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    expect(await screen.findByText("failedToUpdate")).toBeInTheDocument();
    expect(mocks.refreshUser).toHaveBeenCalledTimes(2);
    expect(mocks.updateCustomer).toHaveBeenCalledOnce();

    // Back in the first customer's session, it saves again.
    mocks.getCustomer.mockResolvedValue({ id: mocks.user.id });
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(mocks.updateCustomer).toHaveBeenCalledTimes(2));
  });

  it("shows a date and time that was read again", async () => {
    const callAt = (value: string): ShopperFields => ({
      definitions: [
        {
          ...nickname,
          id: "cfdef_call",
          full_key: "profile.call_at",
          label: "Call me at",
          field_type: "date_time",
        },
      ],
      values: { "profile.call_at": value },
      failed: false,
    });
    const { rerender } = render(
      <ProfileContent
        country="us"
        customFields={callAt(new Date(2030, 5, 15, 12).toISOString())}
      />,
    );
    const date = await screen.findByRole("textbox", { name: /Call me at/ });
    expect(date).toHaveValue("06/15/2030");

    rerender(
      <ProfileContent
        country="us"
        customFields={callAt(new Date(2030, 5, 18, 12).toISOString())}
      />,
    );
    expect(date).toHaveValue("06/18/2030");
  });

  const refusedForOtherFields = {
    success: false,
    error: "Unknown field",
    fieldErrors: {},
    fieldsChanged: true,
  };

  it("says when the fields could not be read again, and keeps them", async () => {
    mocks.updateCustomer.mockResolvedValue(refusedForOtherFields);
    mocks.getProfileFields.mockRejectedValueOnce(new Error("offline"));
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());

    expect(await screen.findByText("loadFailed")).toBeInTheDocument();
    expect(input("Nickname")).toHaveValue("Joe");

    // Saving does not read them, so the message stays.
    mocks.updateCustomer.mockResolvedValue({ success: true });
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());
    await waitFor(() => expect(save()).toBeDisabled());
    await waitFor(() => expect(input("Nickname")).toBeEnabled());
    expect(screen.getByText("loadFailed")).toBeInTheDocument();

    mocks.getProfileFields.mockResolvedValue({
      ...fields,
      values: { "profile.nickname": "Joe" },
      definitions: [nickname],
    });
    fireEvent.click(screen.getByRole("button", { name: "tryAgain" }));
    await waitFor(() =>
      expect(screen.queryByText("loadFailed")).not.toBeInTheDocument(),
    );
    expect(input("Nickname")).toHaveValue("Joe");
    expect(
      screen.queryByLabelText("optionalField:Team"),
    ).not.toBeInTheDocument();
  });

  it("does not let a read from before a save undo it", async () => {
    let answerOldRead = (_fields: ShopperFields): void => {};
    mocks.updateCustomer.mockResolvedValueOnce(refusedForOtherFields);
    mocks.getProfileFields
      .mockReturnValueOnce(
        new Promise<ShopperFields>((resolve) => {
          answerOldRead = resolve;
        }),
      )
      .mockResolvedValueOnce({
        ...fields,
        values: { "profile.nickname": "Joe", "profile.team": "Blue" },
      });
    render(<ProfileContent country="us" customFields={fields} />);
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());
    await waitFor(() => expect(mocks.getProfileFields).toHaveBeenCalledOnce());
    await waitFor(() => expect(save()).toBeEnabled());

    fireEvent.click(save());
    // The save reads the fields again, and that answer is the one shown.
    await waitFor(() => expect(input("Team")).toHaveValue("Blue"));
    await act(async () => answerOldRead(fields));
    expect(input("Nickname")).toHaveValue("Joe");
    expect(input("Team")).toHaveValue("Blue");
  });

  it("says when a later server render could not read the fields", () => {
    const unread = { definitions: [], values: {}, failed: true };
    const { rerender } = render(
      <ProfileContent country="us" customFields={fields} />,
    );
    // An expired session is no failure to report.
    rerender(
      <ProfileContent country="us" customFields={{ ...unread, stale: true }} />,
    );
    expect(screen.queryByText("loadFailed")).not.toBeInTheDocument();

    rerender(<ProfileContent country="us" customFields={unread} />);
    expect(screen.getByText("loadFailed")).toBeInTheDocument();
    expect(input("Nickname")).toHaveValue("Jo");

    rerender(<ProfileContent country="us" customFields={{ ...fields }} />);
    expect(screen.queryByText("loadFailed")).not.toBeInTheDocument();
  });

  it("does not let a read replace a newer server render", async () => {
    let answerOldRead = (_fields: ShopperFields): void => {};
    mocks.updateCustomer.mockResolvedValue(refusedForOtherFields);
    mocks.getProfileFields.mockReturnValue(
      new Promise<ShopperFields>((resolve) => {
        answerOldRead = resolve;
      }),
    );
    const { rerender } = render(
      <ProfileContent country="us" customFields={fields} />,
    );
    fireEvent.change(input("Nickname"), { target: { value: "Joe" } });
    fireEvent.click(save());
    await waitFor(() => expect(mocks.getProfileFields).toHaveBeenCalledOnce());

    rerender(
      <ProfileContent
        country="us"
        customFields={{ ...fields, values: { "profile.team": "Blue" } }}
      />,
    );
    await act(async () => answerOldRead(fields));
    expect(input("Team")).toHaveValue("Blue");
  });
});
