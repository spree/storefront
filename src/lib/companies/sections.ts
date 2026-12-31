import type { Company } from "@spree/sdk";
import { can } from "./permissions";

export type CompanySection = "members" | "addresses" | "tax" | "orders";

/**
 * The sections of the company area the signed-in customer may open. Orders is
 * always one of them: without `read_company_orders` it lists their own.
 */
export function companySections(
  company: Pick<Company, "permissions">,
): CompanySection[] {
  const sections: CompanySection[] = [];
  if (can(company, "read_company_members")) sections.push("members");
  if (can(company, "read_company_addresses")) sections.push("addresses");
  if (can(company, "read_company_profile")) sections.push("tax");
  sections.push("orders");
  return sections;
}

/** Where a customer registers their company, without the prefix. */
export const COMPANY_REGISTRATION_PATH = "/account/company/register";

/**
 * Where someone without an account registers as a customer and registers their
 * company at once, without the prefix.
 */
export const BUSINESS_REGISTRATION_PATH = "/account/register/business";

/**
 * Where to send a shopper who needs an active company: a guest to register
 * with one, and a customer to their company's page, which leads one who has
 * none to registering it.
 */
export function companyEntryPath(
  basePath: string,
  { guest }: { guest: boolean },
): string {
  return `${basePath}${guest ? BUSINESS_REGISTRATION_PATH : "/account/company"}`;
}

/** The address of a company's page in the account, or of one of its sections. */
export function companyPath(
  basePath: string,
  companyId: string,
  section?: CompanySection,
): string {
  const path = `${basePath}/account/company/${encodeURIComponent(companyId)}`;
  return section ? `${path}/${section}` : path;
}

export interface CompanyTreeItem<T> {
  company: T;
  /** How many of the listed companies are above this one. */
  depth: number;
}

/**
 * Companies in the order a picker lists them: each one followed by those below
 * it, by name. A company whose parent is not in the list starts a tree of its
 * own, as the customer may act for a division and not for what is above it.
 */
export function companyTree<
  T extends Pick<Company, "id" | "name" | "parent_id">,
>(companies: T[]): CompanyTreeItem<T>[] {
  const ids = new Set(companies.map((company) => company.id));
  const byParent = new Map<string | null, T[]>();
  for (const company of companies) {
    const parent =
      company.parent_id && ids.has(company.parent_id)
        ? company.parent_id
        : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), company]);
  }

  const listBelow = (
    parent: string | null,
    depth: number,
  ): CompanyTreeItem<T>[] =>
    (byParent.get(parent) ?? [])
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .flatMap((company) => [
        { company, depth },
        ...listBelow(company.id, depth + 1),
      ]);

  return listBelow(null, 0);
}
