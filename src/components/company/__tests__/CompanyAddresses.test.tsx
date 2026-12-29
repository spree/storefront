import type { Address, Company } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/lib/data/companies", () => ({
  createCompanyAddress: vi.fn(),
  updateCompanyAddress: vi.fn(),
  deleteCompanyAddress: vi.fn(),
}));
vi.mock("@/lib/data/addresses", () => ({
  createAddress: vi.fn(),
  updateAddress: vi.fn(),
  deleteAddress: vi.fn(),
}));
vi.mock("@/lib/data/countries", () => ({ getCountry: vi.fn() }));

import { CompanyAddresses } from "../CompanyAddresses";

const company = {
  id: "comp_1",
  name: "Acme",
  permissions: ["write_company_addresses"],
} as Company;
const address = (id: string, full_name: string) =>
  ({
    id,
    full_name,
    owner: { id: "comp_1", type: "company", name: "Acme" },
  }) as Address;

it("drops an address a colleague removed once the page is read again", () => {
  const dock = address("addr_1", "Dock Desk");
  const office = address("addr_2", "Front Office");
  const { rerender } = render(
    <CompanyAddresses
      company={company}
      addresses={[dock, office]}
      countries={[]}
    />,
  );
  expect(screen.getByRole("heading", { name: "Dock Desk" })).toBeVisible();

  rerender(
    <CompanyAddresses company={company} addresses={[office]} countries={[]} />,
  );
  expect(screen.queryByRole("heading", { name: "Dock Desk" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Front Office" })).toBeVisible();
});
