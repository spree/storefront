import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  known: undefined as string[] | undefined,
  note: "none" as string | undefined,
  actable: vi.fn(),
  setBuyingNote: vi.fn(),
  held: null as { id: string; refused: boolean } | null,
  setBuyingCompany: vi.fn(),
  companies: vi.fn(),
  products: vi.fn(),
  renewSession: vi.fn(),
  setBlockedCompanies: vi.fn(),
}));
const { companies, renewSession, setBlockedCompanies } = mocks;

vi.mock("@/lib/spree", () => ({
  getClient: () => ({
    account: { companies: mocks.companies },
    products: { list: mocks.products },
    companies: { list: mocks.actable },
    channel: { get: async () => ({ storefront_access: "public" }) },
  }),
  getBlockedCompanies: async () => mocks.known,
  setBlockedCompanies: mocks.setBlockedCompanies,
  getBuyingNote: async () => mocks.note,
  setBuyingNote: mocks.setBuyingNote,
  getBuyingCompany: async () => mocks.held,
  setBuyingCompany: mocks.setBuyingCompany,
  renewSession: mocks.renewSession,
  withAuthRefresh: (fn: (options: unknown) => unknown) => fn({ token: "jwt" }),
}));

import { noteBlockedCompanies, renewAfterApproval } from "../company-access";

const answer = (status: string, awaitingEmail = false) => {
  companies.mockResolvedValue({
    data: [
      {
        company: {
          id: "comp_1",
          status,
          parent_id: null,
          awaiting_email_confirmation: awaitingEmail,
        },
        role: { permissions: ["write_company_members"] },
      },
    ],
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.known = undefined;
  mocks.note = "none";
  mocks.held = null;
  mocks.actable.mockResolvedValue({ data: [], meta: { pages: 1 } });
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
    answer("active", true);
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

describe("noting who has a choice", () => {
  const actable = (id: string) => ({
    id,
    name: id,
    status: "active",
    ancestors: [],
    parent_id: null,
    permissions: ["write_company_carts"],
  });
  const belongsTo = (...ids: string[]) => {
    companies.mockResolvedValue({
      data: ids.map((id) => ({
        company_id: id,
        company: actable(id),
        role: { permissions: [] },
      })),
    });
    mocks.actable.mockResolvedValue({
      data: ids.map(actable),
      meta: { pages: 1 },
    });
  };

  it("costs a customer in no company nothing more", async () => {
    companies.mockResolvedValue({ data: [] });
    await noteBlockedCompanies({ token: "new" });
    expect(mocks.setBuyingNote).toHaveBeenCalledWith("none");
    expect(mocks.actable).not.toHaveBeenCalled();
  });

  it("tells the only company from a choice", async () => {
    belongsTo("comp_1");
    await noteBlockedCompanies({ token: "new" });
    expect(mocks.setBuyingNote).toHaveBeenLastCalledWith("comp_1");
    belongsTo("comp_1", "comp_2");
    await noteBlockedCompanies({ token: "new" });
    expect(mocks.setBuyingNote).toHaveBeenLastCalledWith("choice");
  });

  it("looks again at a member who can't buy yet", async () => {
    belongsTo("comp_1", "comp_2");
    mocks.actable.mockResolvedValue({ data: [], meta: { pages: 1 } });
    await noteBlockedCompanies({ token: "new" });
    mocks.known = [];
    mocks.note = mocks.setBuyingNote.mock.lastCall?.[0];

    belongsTo("comp_1", "comp_2");
    await renewAfterApproval({ sessionRenewed: true });
    expect(mocks.setBuyingNote).toHaveBeenLastCalledWith("choice");
  });

  it("looks again when the session is renewed, except without a company", async () => {
    mocks.known = [];
    mocks.note = "comp_1";
    belongsTo("comp_1", "comp_2");
    await renewAfterApproval();
    expect(companies).not.toHaveBeenCalled();
    await renewAfterApproval({ sessionRenewed: true });
    expect(mocks.setBuyingNote).toHaveBeenCalledWith("choice");

    companies.mockClear();
    mocks.note = "none";
    await renewAfterApproval({ sessionRenewed: true });
    expect(companies).not.toHaveBeenCalled();
  });

  it("names the company that was the only one, as the cart is for it", async () => {
    mocks.known = [];
    mocks.note = "comp_1";
    belongsTo("comp_1", "comp_2");
    await renewAfterApproval({ sessionRenewed: true });
    expect(mocks.setBuyingCompany).toHaveBeenCalledWith({
      id: "comp_1",
      refused: false,
    });

    mocks.setBuyingCompany.mockClear();
    mocks.held = { id: "comp_2", refused: false };
    await renewAfterApproval({ sessionRenewed: true });
    mocks.held = null;
    belongsTo("comp_2", "comp_3");
    await renewAfterApproval({ sessionRenewed: true });
    expect(mocks.setBuyingCompany).not.toHaveBeenCalled();
  });
});
