import { expect, it } from "vitest";
import { companyEntryPath, decodeCompanyDraft, encodeCompanyDraft } from "..";

const draft = {
  customerId: "cus_1",
  name: "Żółw & Söhne; “Ltd”",
  customFields: [
    { key: "company.vat", value: "PL123" },
    { key: "company.exempt", value: false },
    { key: "company.regions", value: ["north", "south"] },
  ],
};

it("reads back what it wrote, in a form a cookie can hold", () => {
  const value = encodeCompanyDraft(draft) ?? "";
  expect(value).toMatch(/^[\w-]+$/);
  expect(decodeCompanyDraft(value)).toEqual(draft);
});

it("keeps nothing that a browser would drop", () => {
  expect(encodeCompanyDraft({ ...draft, name: "x".repeat(4000) })).toBeNull();
});

it.each([
  undefined,
  "",
  "not a draft",
  Buffer.from("null").toString("base64url"),
  Buffer.from('{"customerId":"cus_1"}').toString("base64url"),
  Buffer.from(
    '{"customerId":"cus_1","name":"A","customFields":[{"key":"a","value":{}}]}',
  ).toString("base64url"),
])("reads nothing from %s", (value) => {
  expect(decodeCompanyDraft(value)).toBeNull();
});

it("sends a guest to register, and a customer to their company", () => {
  expect(companyEntryPath("/us/en", { guest: true })).toBe(
    "/us/en/account/register/business",
  );
  expect(companyEntryPath("/us/en", { guest: false })).toBe(
    "/us/en/account/company",
  );
});
