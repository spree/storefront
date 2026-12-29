import type { CompanyMembership, CompanyRole } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  change: vi.fn(),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));
vi.mock("sonner", () => ({
  toast: { error: mocks.error, success: mocks.success },
}));
vi.mock("@/lib/data/companies", () => ({
  changeCompanyMemberRole: mocks.change,
  removeCompanyMember: vi.fn(),
}));

import { MemberRow } from "../MemberRow";

const role = (name: string): CompanyRole => ({
  id: `crole_${name}`,
  name,
  permissions: [],
});
const member: CompanyMembership = {
  id: "cmem_1",
  company_id: "comp_1",
  customer_id: "cust_1",
  role_id: "crole_buyer",
  role: role("buyer"),
  email: "ben@example.com",
  full_name: "Ben Buyer",
};
const ALL = { changeRole: true, remove: true };

function renderRow(props: Partial<Parameters<typeof MemberRow>[0]> = {}) {
  render(
    <MemberRow
      member={member}
      roles={[role("admin"), role("buyer")]}
      actions={ALL}
      isSelf={false}
      {...props}
    />,
  );
}

function pickAdmin() {
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "crole_admin" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "saveRoleOf:ben@example.com" }),
  );
}

describe("MemberRow", () => {
  beforeEach(() => vi.clearAllMocks());

  it("only shows the role when nothing may be changed", () => {
    renderRow({ actions: { changeRole: false, remove: false } });
    expect(screen.getByText("Buyer")).toBeInTheDocument();
    expect(screen.getByText("Ben Buyer")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("saves a role only when asked to", async () => {
    mocks.change.mockResolvedValue({ success: true, data: member });
    renderRow();
    expect(screen.queryByRole("button", { name: /saveRoleOf/ })).toBeNull();
    pickAdmin();

    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    expect(mocks.change).toHaveBeenCalledWith(
      "comp_1",
      "cmem_1",
      "crole_admin",
    );
  });

  it.each([
    [{ reason: "forbidden", error: "Access denied" }, "forbidden"],
    [{ reason: "invalid", error: "Keep one manager" }, "Keep one manager"],
  ])("explains a refusal the page did not expect", async (refusal, message) => {
    mocks.change.mockResolvedValue({ success: false, ...refusal });
    renderRow();
    pickAdmin();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(message));
  });

  it("explains a request that never arrived", async () => {
    mocks.change.mockRejectedValue(new TypeError("fetch failed"));
    renderRow();
    pickAdmin();
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("error"));
  });

  it("drops a picked role that can no longer be given", () => {
    const row = (roles: CompanyRole[]) => (
      <MemberRow member={member} roles={roles} actions={ALL} isSelf={false} />
    );
    const { rerender } = render(row([role("admin"), role("buyer")]));
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "crole_admin" },
    });

    rerender(row([role("buyer"), role("viewer")]));
    expect(screen.getByRole("combobox")).toHaveValue("crole_buyer");
    expect(screen.queryByRole("button", { name: /saveRoleOf/ })).toBeNull();
  });

  it("does not let a member remove themself here", () => {
    renderRow({ isSelf: true });
    expect(screen.queryByRole("button", { name: /removeMember/ })).toBeNull();
  });
});
