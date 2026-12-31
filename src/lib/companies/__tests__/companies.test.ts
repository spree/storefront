import type { Address, CompanyRole } from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  can,
  canEditCompanyAddress,
  companyOrdersScope,
  companyPath,
  companyRefusal,
  companySections,
  companyTree,
  invitationStep,
  leastPrivilegedRole,
  memberActions,
  roleLabel,
} from "..";

const BUYER = [
  "read_company_profile",
  "read_company_addresses",
  "write_company_carts",
];
const role = (name: string, permissions: string[]): CompanyRole => ({
  id: `crole_${name}`,
  name,
  permissions,
});

describe("companyRefusal for registration", () => {
  it("tells a closed registration from a role that lacks permission", () => {
    const refused = (status: number, code: string) =>
      companyRefusal(
        new SpreeError({ error: { code, message: "No" } }, status),
      );
    expect(refused(403, "company_registration_disabled")).toBe(
      "registration_closed",
    );
    expect(refused(403, "access_denied")).toBe("forbidden");
    expect(refused(429, "rate_limited")).toBe("too_many");
  });
});

describe("can", () => {
  it("asks for the exact key", () => {
    expect(can({ permissions: BUYER }, "read_company_addresses")).toBe(true);
    expect(can({ permissions: BUYER }, "write_company_addresses")).toBe(false);
  });

  it("reads what it may write", () => {
    expect(
      can({ permissions: ["write_company_members"] }, "read_company_members"),
    ).toBe(true);
  });

  it("allows nothing when the API sent no permissions", () => {
    expect(can({}, "read_company_profile")).toBe(false);
  });
});

describe("companySections", () => {
  it("leaves out what the role may not read, and always offers orders", () => {
    expect(companySections({ permissions: BUYER })).toEqual([
      "addresses",
      "tax",
      "orders",
    ]);
    expect(companySections({ permissions: [] })).toEqual(["orders"]);
    expect(
      companySections({
        permissions: ["write_company_members", "read_company_addresses"],
      }),
    ).toEqual(["members", "addresses", "orders"]);
  });
});

describe("companyOrdersScope", () => {
  it("is the whole company's only with its key", () => {
    expect(companyOrdersScope({ permissions: BUYER })).toBe("own");
    expect(companyOrdersScope({ permissions: ["read_company_orders"] })).toBe(
      "company",
    );
  });
});

describe("memberActions", () => {
  const manager = {
    permissions: ["read_company_profile", "write_company_members"],
  };

  it("needs the key that manages members", () => {
    expect(
      memberActions({ permissions: BUYER }, { role: role("buyer", BUYER) }),
    ).toEqual({ changeRole: false, remove: false });
  });

  it("leaves a member whose role allows more alone", () => {
    const admin = role("admin", [
      "write_company_members",
      "read_company_orders",
    ]);
    expect(memberActions(manager, { role: admin }).remove).toBe(false);
    expect(
      memberActions(
        { permissions: [...manager.permissions, "read_company_orders"] },
        { role: admin },
      ).remove,
    ).toBe(true);
  });

  it("does not trip over a read key the manager holds by writing", () => {
    expect(
      memberActions(manager, { role: role("clerk", ["read_company_members"]) })
        .changeRole,
    ).toBe(true);
  });
});

describe("canEditCompanyAddress", () => {
  const ownedBy = (id: string) =>
    ({ owner: { id, type: "company", name: "Acme" } }) as Pick<
      Address,
      "owner"
    >;

  it("allows the company's own entries and not inherited ones", () => {
    const company = { id: "comp_1", permissions: ["write_company_addresses"] };
    expect(canEditCompanyAddress(company, ownedBy("comp_1"))).toBe(true);
    expect(canEditCompanyAddress(company, ownedBy("comp_parent"))).toBe(false);
    expect(canEditCompanyAddress(company, { owner: null })).toBe(false);
  });

  it("allows nothing without the key", () => {
    expect(
      canEditCompanyAddress(
        { id: "comp_1", permissions: BUYER },
        ownedBy("comp_1"),
      ),
    ).toBe(false);
  });
});

describe("companyTree", () => {
  const node = (id: string, name: string, parent_id: string | null = null) => ({
    id,
    name,
    parent_id,
  });

  it("lists each company followed by those below it", () => {
    const tree = companyTree([
      node("north", "North", "acme"),
      node("zeta", "Zeta"),
      node("acme", "Acme"),
      node("depot", "Depot", "north"),
      node("east", "East", "acme"),
    ]);
    expect(tree.map(({ company, depth }) => [company.name, depth])).toEqual([
      ["Acme", 0],
      ["East", 1],
      ["North", 1],
      ["Depot", 2],
      ["Zeta", 0],
    ]);
  });

  it("keeps a division whose parent the customer may not act for", () => {
    expect(companyTree([node("north", "North", "acme")])).toHaveLength(1);
  });
});

describe("companyPath", () => {
  it("builds the company's page and its sections", () => {
    expect(companyPath("/us/en", "comp_1")).toBe(
      "/us/en/account/company/comp_1",
    );
    expect(companyPath("/us/en", "comp_1", "orders")).toBe(
      "/us/en/account/company/comp_1/orders",
    );
  });
});

describe("companyRefusal", () => {
  it.each([
    [401, "signed_out"],
    [403, "forbidden"],
    [404, "not_found"],
    [422, "invalid"],
    [500, "error"],
  ])("reads a %i as %s", (status, refusal) => {
    expect(
      companyRefusal(
        new SpreeError({ error: { code: "x", message: "x" } }, status),
      ),
    ).toBe(refusal);
  });

  it("reads anything else as an error", () => {
    expect(companyRefusal(new TypeError("fetch failed"))).toBe("error");
    expect(companyRefusal(undefined)).toBe("error");
  });
});

describe("roles", () => {
  it("names a role as people read it", () => {
    expect(roleLabel({ name: "buyer" })).toBe("Buyer");
    expect(roleLabel({ name: "Site manager" })).toBe("Site manager");
  });

  it("starts an invitation on the role that allows the least", () => {
    const buyer = role("anything", BUYER);
    expect(leastPrivilegedRole([role("other", [...BUYER, "x"]), buyer])).toBe(
      buyer,
    );
    expect(leastPrivilegedRole([])).toBeUndefined();
  });

  it("puts managing members last, and changing things after reading", () => {
    const manager = role("manager", ["write_company_members"]);
    const buyer = role("buyer", BUYER);
    const viewer = role("viewer", [
      "read_company_profile",
      "read_company_addresses",
      "read_company_orders",
      "read_company_members",
    ]);
    expect(leastPrivilegedRole([manager, buyer, viewer])).toBe(viewer);
    expect(leastPrivilegedRole([manager, buyer])).toBe(buyer);
  });

  it("counts what a role may read by writing", () => {
    const editor = role("editor", ["write_company_addresses"]);
    const reader = role("reader", ["read_company_addresses"]);
    expect(leastPrivilegedRole([editor, reader])).toBe(reader);
    expect(leastPrivilegedRole([reader, editor])).toBe(reader);
  });
});

describe("invitationStep", () => {
  const invitation = { email: "ada@example.com" };

  it("asks a guest who they are", () => {
    expect(invitationStep(invitation, null)).toBe("identify");
  });

  it("lets the person invited join, however their email is typed", () => {
    expect(invitationStep(invitation, { email: " Ada@Example.com" })).toBe(
      "join",
    );
  });

  it("stops anyone else", () => {
    expect(invitationStep(invitation, { email: "ben@example.com" })).toBe(
      "wrong_account",
    );
  });
});
