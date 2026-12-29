import type { Address, Company, CompanyMembership } from "@spree/sdk";

/** What a company role lets its holder do. Spree plugins can add more keys. */
export type CompanyPermission =
  | "read_company_profile"
  | "write_company_profile"
  | "read_company_addresses"
  | "write_company_addresses"
  | "read_company_carts"
  | "write_company_carts"
  | "read_company_orders"
  | "read_company_members"
  | "write_company_members";

function grants(keys: readonly string[], key: string): boolean {
  if (keys.includes(key)) return true;
  // A role lists its keys as staff ticked them, and writing implies reading.
  return key.startsWith("read_") && keys.includes(`write_${key.slice(5)}`);
}

/**
 * Whether the signed-in customer may do something for a company. Asks the
 * company's own `permissions`, which Spree works out for the caller, and never
 * a role's name: stores rename roles and add their own.
 */
export function can(
  company: Pick<Company, "permissions">,
  key: CompanyPermission,
): boolean {
  return grants(company.permissions ?? [], key);
}

export interface MemberActions {
  changeRole: boolean;
  remove: boolean;
}

/**
 * What the signed-in customer may do to another member. Managing members is
 * not enough: nobody changes or removes someone whose role allows more than
 * their own. Spree also keeps the last member who can manage members, which
 * only its answer to the request can tell.
 */
export function memberActions(
  company: Pick<Company, "permissions">,
  member: Pick<CompanyMembership, "role">,
): MemberActions {
  const allowed =
    can(company, "write_company_members") &&
    member.role.permissions.every((key) =>
      grants(company.permissions ?? [], key),
    );
  return { changeRole: allowed, remove: allowed };
}

/**
 * Whether the signed-in customer may edit or remove an address in a company's
 * book. The book also lists what the company inherits from those above it,
 * and only the company that owns an address can change it.
 */
export function canEditCompanyAddress(
  company: Pick<Company, "id" | "permissions">,
  address: Pick<Address, "owner">,
): boolean {
  return (
    can(company, "write_company_addresses") && address.owner?.id === company.id
  );
}

/**
 * Whose orders a company's order list holds: everyone's, or only those the
 * customer placed. Spree answers both the same way, so the page has to say.
 */
export function companyOrdersScope(
  company: Pick<Company, "permissions">,
): "company" | "own" {
  return can(company, "read_company_orders") ? "company" : "own";
}
