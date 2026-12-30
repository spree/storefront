import type { Company } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { buyingChoices, buyingForView, cartBuyer } from "..";

function company(
  id: string,
  {
    parent = null,
    status = "active",
    permissions = ["write_company_carts"],
  }: {
    parent?: string | null;
    status?: Company["status"];
    permissions?: string[];
  } = {},
): Company {
  return {
    id,
    name: id,
    status,
    permissions,
    parent_id: parent,
    ancestors: parent ? [{ id: parent, name: parent, kind: "company" }] : [],
    awaiting_email_confirmation: false,
  } as Company;
}

function choices(
  companies: Company[],
  memberOf: string[],
  companyRequired = false,
) {
  return buyingChoices(
    { companies, memberships: memberOf.map((company_id) => ({ company_id })) },
    { companyRequired },
  );
}

const NAMES_NONE = { company_id: null };
const two = [company("bakery"), company("cafe")];
const tree = [company("acme"), company("north", { parent: "acme" })];

describe("buyingChoices", () => {
  it("offers several companies and a personal purchase", () => {
    expect(choices(two, ["bakery", "cafe"])).toEqual({
      companies: [
        { id: "bakery", name: "bakery", depth: 0 },
        { id: "cafe", name: "cafe", depth: 0 },
      ],
      impliedCompanyId: null,
      personal: true,
    });
  });

  it("leaves out what the customer can't buy for", () => {
    const { companies } = choices(
      [
        ...two,
        company("closed", { status: "closed" }),
        company("books", { permissions: ["read_company_orders"] }),
      ],
      ["bakery", "cafe", "closed", "books"],
    );
    expect(companies.map(({ id }) => id)).toEqual(["bakery", "cafe"]);
  });

  it("offers no personal purchase where the store sells only to companies", () => {
    expect(choices(two, ["bakery", "cafe"], true).personal).toBe(false);
  });

  // Spree prices a cart for a sole company even when the cart names none.
  it("implies the only company the customer belongs to, not its divisions", () => {
    expect(choices(tree, ["acme"])).toMatchObject({
      companies: [
        { id: "acme", depth: 0 },
        { id: "north", depth: 1 },
      ],
      impliedCompanyId: "acme",
      personal: false,
    });
    expect(choices(tree, ["acme", "north"]).impliedCompanyId).toBeNull();
  });
});

describe("cartBuyer", () => {
  it("reads the company the cart names", () => {
    expect(
      cartBuyer({ company_id: "cafe" }, choices(two, ["bakery", "cafe"])),
    ).toEqual({ kind: "company", companyId: "cafe" });
  });

  it("tells a personal purchase from one still to decide", () => {
    const members = ["bakery", "cafe"];
    expect(cartBuyer(NAMES_NONE, choices(two, members)).kind).toBe("personal");
    expect(cartBuyer(NAMES_NONE, choices(two, members, true)).kind).toBe(
      "undecided",
    );
  });

  it("falls back to the implied company", () => {
    expect(cartBuyer(NAMES_NONE, choices(tree, ["acme"]))).toEqual({
      kind: "company",
      companyId: "acme",
    });
  });

  it("notices a company the customer lost", () => {
    expect(
      cartBuyer({ company_id: "gone" }, choices(two, ["bakery", "cafe"])).kind,
    ).toBe("lost");
  });
});

describe("buyingForView", () => {
  const view = (
    given: ReturnType<typeof choices>,
    company_id: string | null = null,
  ) => buyingForView(cartBuyer({ company_id }, given), given);

  it("shows a choice only when there is one", () => {
    expect(view(choices(two, ["bakery", "cafe"]))).toBe("choice");
    expect(view(choices(tree, ["acme"]))).toBe("choice");
    expect(view(choices([company("acme")], ["acme"]))).toBe("name");
    expect(view(choices([], []))).toBeNull();
  });

  it("lets go of a lost company, also with no other to buy for", () => {
    const none = choices([], [], true);
    expect(none.personal).toBe(true);
    expect(view(none, "gone")).toBe("choice");
  });
});
