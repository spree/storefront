import type { CompanyStatus } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  blockedCompanyIds,
  buyableCompanies,
  canRegisterCompany,
  hiddenPriceReason,
  soleBuyingCompany,
  tradingBlock,
} from "..";

const company = (
  id: string,
  status: CompanyStatus = "active",
  ancestorIds: string[] = [],
) => ({
  id,
  name: id.toUpperCase(),
  status,
  parent_id: ancestorIds.at(-1) ?? null,
  ancestors: ancestorIds.map((ancestor) => ({
    id: ancestor,
    name: ancestor.toUpperCase(),
    kind: "company" as const,
  })),
});

describe("tradingBlock", () => {
  it("is null while the company and those above it are active", () => {
    const division = company("north", "active", ["acme"]);
    expect(tradingBlock(division, [division, company("acme")])).toBeNull();
  });

  it("names the company's own status first", () => {
    const division = company("north", "denied", ["acme"]);
    expect(tradingBlock(division, [company("acme", "closed")])).toEqual({
      status: "denied",
      parent: null,
    });
  });

  it("names the nearest inactive company above an active division", () => {
    const team = company("team", "active", ["acme", "north"]);
    expect(
      tradingBlock(team, [
        company("acme", "suspended"),
        company("north", "pending", ["acme"]),
      ]),
    ).toEqual({ status: "pending", parent: { id: "north", name: "NORTH" } });
  });

  // Spree sends no status for an ancestor, so there is nothing to claim.
  it("stays silent about a parent the customer has no access to", () => {
    const division = company("north", "active", ["acme"]);
    expect(tradingBlock(division, [division])).toBeNull();
  });
});

describe("canRegisterCompany", () => {
  it("allows one company at the top of a tree for each customer", () => {
    expect(canRegisterCompany([])).toBe(true);
    expect(canRegisterCompany([{ company: company("acme", "denied") }])).toBe(
      false,
    );
  });

  it("does not count a membership in a division alone", () => {
    expect(
      canRegisterCompany([{ company: company("north", "active", ["acme"]) }]),
    ).toBe(true);
  });
});

describe("buyableCompanies", () => {
  const buys = { permissions: ["write_company_carts"] };

  it("keeps the active companies the customer's role lets them buy for", () => {
    const acme = { ...company("acme"), ...buys };
    const north = { ...company("north", "active", ["acme"]), ...buys };
    expect(
      buyableCompanies([
        acme,
        north,
        { ...company("new", "pending"), ...buys },
        { ...company("books"), permissions: ["read_company_carts"] },
        { ...company("mail"), ...buys, awaiting_email_confirmation: true },
      ]),
    ).toEqual([acme, north]);
  });

  it("leaves out a division of a company that can't trade", () => {
    expect(
      buyableCompanies([
        { ...company("acme", "suspended"), ...buys },
        { ...company("north", "active", ["acme"]), ...buys },
      ]),
    ).toEqual([]);
  });
});

describe("soleBuyingCompany", () => {
  const buyable = (id: string, status: CompanyStatus = "active") => ({
    ...company(id, status),
    permissions: ["write_company_carts"],
    awaiting_email_confirmation: false,
  });

  it("takes the only active company the customer may buy for", () => {
    const acme = buyable("acme");
    expect(
      soleBuyingCompany([
        { company: acme },
        { company: buyable("new", "pending") },
        {
          company: {
            ...buyable("books"),
            permissions: ["read_company_orders"],
          },
        },
        { company: { ...buyable("mail"), awaiting_email_confirmation: true } },
      ]),
    ).toBe(acme);
  });

  it("does not count a division of a company that can't trade", () => {
    const bakery = buyable("bakery");
    const north = {
      ...company("north", "active", ["acme"]),
      permissions: ["write_company_carts"],
    };
    expect(
      soleBuyingCompany([
        { company: bakery },
        { company: buyable("acme", "suspended") },
        { company: north },
      ]),
    ).toBe(bakery);
  });

  it("does not guess between several, nor invent one", () => {
    expect(
      soleBuyingCompany([
        { company: buyable("acme") },
        { company: buyable("other") },
      ]),
    ).toBeNull();
    expect(soleBuyingCompany([])).toBeNull();
  });
});

it("lists the companies that can't trade", () => {
  expect(
    blockedCompanyIds([
      { company: company("acme") },
      { company: company("new", "pending") },
      { company: company("old", "suspended") },
    ]),
  ).toEqual(["new", "old"]);
});

describe("hiddenPriceReason", () => {
  it.each([
    ["login_required", true, "sign_in"],
    ["company_required", true, "register"],
    ["company_required", false, "company_only"],
    ["approval_pending", false, "approval"],
    ["email_confirmation_required", true, "confirm_email"],
    ["credit_check", true, "other"],
    [null, true, null],
    [undefined, true, null],
  ])("reads %s with registration %s as %s", (access, open, reason) => {
    expect(hiddenPriceReason(access, { companyRegistration: open })).toBe(
      reason,
    );
  });
});
