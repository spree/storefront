import type { Company } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  certificateContentType,
  certificateState,
  likelyTaxNumberKind,
  taxAccess,
  taxOwner,
} from "../tax";

describe("taxAccess", () => {
  const company = {
    kind: "company",
    status: "active",
    permissions: ["write_company_profile"],
  } as Pick<Company, "kind" | "status" | "permissions">;

  it.each([
    ["an active company", {}, "edit"],
    ["one waiting for approval", { status: "pending" }, "edit"],
    ["a suspended one", { status: "suspended" }, "edit"],
    ["a denied one", { status: "denied" }, "closed"],
    ["a closed one", { status: "closed" }, "closed"],
    ["a division", { kind: "division" }, "inherited"],
    [
      "a member who may only look",
      { permissions: ["read_company_profile"] },
      "read_only",
    ],
  ])("of %s", (_name, change, access) => {
    expect(taxAccess({ ...company, ...change } as typeof company)).toBe(access);
  });
});

describe("taxOwner", () => {
  it("is the nearest company above a division", () => {
    const division = {
      id: "comp_3",
      name: "Lab",
      kind: "division",
      ancestors: [
        { id: "comp_1", name: "Group", kind: "company" },
        { id: "comp_2", name: "Acme", kind: "company" },
        { id: "comp_4", name: "Research", kind: "division" },
      ],
    } as Pick<Company, "id" | "name" | "kind" | "ancestors">;
    expect(taxOwner(division).name).toBe("Acme");
    expect(taxOwner({ ...division, kind: "company" }).name).toBe("Lab");
  });
});

describe("certificateState", () => {
  const pending = {
    status: "pending",
    active: false,
    lapsed: false,
    withdrawable: true,
  } as const;

  it.each([
    ["waiting", pending],
    ["accepted", { ...pending, status: "verified", active: true }],
    ["expired", { ...pending, status: "verified", lapsed: true }],
    ["expired", { ...pending, lapsed: true }],
    ["revoked", { ...pending, status: "revoked", lapsed: true }],
  ] as const)("is %s", (state, certificate) => {
    expect(certificateState(certificate)).toBe(state);
  });
});

describe("certificateContentType", () => {
  it.each([
    ["form.heic", "", "image/heic"],
    ["FORM.PDF", "application/octet-stream", "application/pdf"],
    ["form.pdf", "image/png", "image/png"],
    ["form", "", ""],
  ])("of %s sent as %j is %j", (name, type, expected) => {
    expect(certificateContentType(new File(["x"], name, { type }))).toBe(
      expected,
    );
  });
});

describe("likelyTaxNumberKind", () => {
  const kinds = ["au_abn", "eu_vat", "gb_vat", "us_ein"].map((kind) => ({
    kind,
  }));

  it.each([
    ["de", "eu_vat"],
    ["gr", "eu_vat"],
    ["gb", "gb_vat"],
    ["us", "us_ein"],
    // The store doesn't know a Swiss number here.
    ["ch", ""],
    ["br", ""],
  ])("in %s is %j", (country, kind) => {
    expect(likelyTaxNumberKind(kinds, country)).toBe(kind);
  });

  it("is the only one there is", () => {
    expect(likelyTaxNumberKind([{ kind: "br_cnpj" }], "us")).toBe("br_cnpj");
  });
});
