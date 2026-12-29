import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  known: undefined as string[] | undefined,
  companies: vi.fn(),
  customer: vi.fn(),
  products: vi.fn(),
  renewSession: vi.fn(),
  setBlockedCompanies: vi.fn(),
}));
const { companies, renewSession, setBlockedCompanies } = mocks;

vi.mock("@/lib/spree", () => ({
  getClient: () => ({
    account: { companies: mocks.companies },
    customer: { get: mocks.customer },
    products: { list: mocks.products },
  }),
  getBlockedCompanies: async () => mocks.known,
  setBlockedCompanies: mocks.setBlockedCompanies,
  renewSession: mocks.renewSession,
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "jwt" }),
}));

import { noteBlockedCompanies, renewAfterApproval } from "../company-access";

const answer = (status: string, emailConfirmed = true) => {
  companies.mockResolvedValue({
    data: [
      {
        company: { id: "comp_1", status, parent_id: null },
        role: { permissions: ["write_company_members"] },
      },
    ],
  });
  mocks.customer.mockResolvedValue({ email_confirmed: emailConfirmed });
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.known = undefined;
  renewSession.mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("renewAfterApproval", () => {
  it("renews the session once a waiting company is active", async () => {
    mocks.known = ["comp_1"];
    answer("active");

    expect(await renewAfterApproval()).toBe(true);
    expect(renewSession).toHaveBeenCalledOnce();
    expect(setBlockedCompanies).toHaveBeenCalledWith([]);
  });

  it("leaves the session alone while the company still waits", async () => {
    mocks.known = ["comp_1"];
    answer("pending");

    expect(await renewAfterApproval()).toBe(false);
    expect(renewSession).not.toHaveBeenCalled();
  });

  it("renews once the email of whoever registered an active company is confirmed", async () => {
    mocks.known = ["email"];
    answer("active", false);
    expect(await renewAfterApproval()).toBe(false);
    expect(setBlockedCompanies).toHaveBeenCalledWith(["email"]);

    answer("active");
    expect(await renewAfterApproval()).toBe(true);
    expect(setBlockedCompanies).toHaveBeenLastCalledWith([]);
  });

  it("renews when the email is confirmed while approval is still due", async () => {
    mocks.known = ["comp_1", "email"];
    answer("pending");

    expect(await renewAfterApproval()).toBe(true);
    expect(setBlockedCompanies).toHaveBeenCalledWith(["comp_1"]);
  });

  it("follows a division whose parent can't trade by the prices it hides", async () => {
    companies.mockResolvedValue({
      data: [
        {
          company: { id: "comp_2", status: "active", parent_id: "comp_1" },
          role: { permissions: ["write_company_carts"] },
        },
      ],
    });
    mocks.customer.mockResolvedValue({ email_confirmed: true });
    mocks.products.mockResolvedValue({
      data: [{ pricing_access: "company_required" }],
    });
    expect(await renewAfterApproval()).toBe(false);
    expect(setBlockedCompanies).toHaveBeenCalledWith(["parent"]);

    mocks.known = ["parent"];
    mocks.products.mockResolvedValue({ data: [{ pricing_access: null }] });
    expect(await renewAfterApproval()).toBe(true);
    expect(setBlockedCompanies).toHaveBeenLastCalledWith([]);
  });

  it("asks nothing about a customer with no waiting company", async () => {
    mocks.known = [];

    expect(await renewAfterApproval()).toBe(false);
    expect(companies).not.toHaveBeenCalled();
  });

  it("looks once at a session it knows nothing about", async () => {
    answer("pending");

    expect(await renewAfterApproval()).toBe(false);
    expect(setBlockedCompanies).toHaveBeenCalledWith(["comp_1"]);
  });

  it("tries again next time when the session can't be renewed", async () => {
    mocks.known = ["comp_1"];
    answer("active");
    renewSession.mockResolvedValue(false);

    expect(await renewAfterApproval()).toBe(false);
    expect(setBlockedCompanies).not.toHaveBeenCalled();
  });

  it("forgets nothing when Spree can't be asked", async () => {
    mocks.known = ["comp_1"];
    companies.mockRejectedValue(new Error("down"));

    expect(await renewAfterApproval()).toBe(false);
    expect(setBlockedCompanies).not.toHaveBeenCalled();
  });
});

it("asks with the token of a session whose cookies are not written yet", async () => {
  answer("suspended");
  await noteBlockedCompanies({ token: "new" });

  expect(companies).toHaveBeenCalledWith({ token: "new" });
  expect(setBlockedCompanies).toHaveBeenCalledWith(["comp_1"]);
});
