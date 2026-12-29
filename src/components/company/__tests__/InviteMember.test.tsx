import type { CompanyRole } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const invite = vi.hoisted(() => vi.fn());

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/data/companies", () => ({ inviteCompanyMember: invite }));

import { InviteMember } from "../InviteMember";

const role = (name: string, permissions: string[]): CompanyRole => ({
  id: `crole_${name}`,
  name,
  permissions,
});
const buyer = role("buyer", []);
const admin = role("admin", ["write_company_members"]);

it("invites with the role it shows after the picked one is taken away", async () => {
  invite.mockResolvedValue({ success: true, data: {} });
  const { rerender } = render(
    <InviteMember companyId="comp_1" roles={[admin, buyer]} />,
  );
  fireEvent.change(screen.getByLabelText("role"), {
    target: { value: admin.id },
  });

  rerender(<InviteMember companyId="comp_1" roles={[buyer]} />);
  expect(screen.getByLabelText("role")).toHaveValue(buyer.id);
  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "ada@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "invite" }));

  await waitFor(() =>
    expect(invite).toHaveBeenCalledWith("comp_1", {
      email: "ada@example.com",
      roleId: buyer.id,
    }),
  );
});

it.each([
  ["email", "grace@example.com"],
  ["role", admin.id],
])("drops the refusal once the %s changes", async (field, value) => {
  invite.mockResolvedValue({
    success: false,
    reason: "invalid",
    error: "Already a member",
  });
  render(<InviteMember companyId="comp_1" roles={[admin, buyer]} />);
  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "ada@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "invite" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Already a member",
  );

  fireEvent.change(screen.getByLabelText(field), { target: { value } });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
