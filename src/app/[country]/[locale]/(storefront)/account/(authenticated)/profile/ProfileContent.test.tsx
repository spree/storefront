import type { CustomFieldDefinition } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ShopperFields } from "@/lib/custom-fields";

const mocks = vi.hoisted(() => ({
  updateCustomer: vi.fn(),
  getProfileFields: vi.fn(),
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
});
