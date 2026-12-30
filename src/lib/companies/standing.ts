import type { Company, CompanyStatus } from "@spree/sdk";
import { can } from "./permissions";

/** Why a company can't trade, by Spree's own status. */
export type InactiveStatus = Exclude<CompanyStatus, "active">;

export interface TradingBlock {
  status: InactiveStatus;
  /** The company above that holds this one back; null when it is its own. */
  parent: Pick<Company, "id" | "name"> | null;
}

/**
 * What keeps a company from trading, or null when nothing is known to. A
 * company trades only while it and every company above it are active.
 *
 * Spree sends a company's ancestors without their status, so one above it is
 * read from `companies`, those the customer may act for. A member of a
 * division alone does not have its parent there, and is not told about it.
 */
export function tradingBlock(
  company: Pick<Company, "status" | "ancestors">,
  companies: Pick<Company, "id" | "name" | "status">[],
): TradingBlock | null {
  if (company.status !== "active") {
    return { status: company.status, parent: null };
  }
  // The nearest first: the ancestors come root first.
  for (const { id } of company.ancestors.toReversed()) {
    const parent = companies.find((candidate) => candidate.id === id);
    if (parent && parent.status !== "active") {
      return {
        status: parent.status,
        parent: { id: parent.id, name: parent.name },
      };
    }
  }
  return null;
}

/**
 * Whether a customer may still register a company. Spree allows one for each
 * customer: any membership at the top of a tree counts, registered or joined,
 * and one in a division alone does not. The store has its own say too
 * (`company_registration`).
 */
export function canRegisterCompany(
  memberships: { company: Pick<Company, "parent_id"> }[],
): boolean {
  return memberships.every(({ company }) => company.parent_id !== null);
}

/**
 * The companies the customer can buy for now: each may trade, as may those
 * above it, and their role lets them buy. Pass every company they may act for
 * (`getCompanyStanding`), so that a parent which can't trade is found. Keeps
 * the order.
 */
export function buyableCompanies<
  T extends Pick<
    Company,
    | "id"
    | "name"
    | "status"
    | "ancestors"
    | "permissions"
    | "awaiting_email_confirmation"
  >,
>(companies: T[]): T[] {
  return companies.filter(
    (company) =>
      tradingBlock(company, companies) === null &&
      !company.awaiting_email_confirmation &&
      can(company, "write_company_carts"),
  );
}

/**
 * The company a purchase is for when the customer has nothing to choose
 * between: the only active one they are a member of and may buy for. Null with
 * several, because the wrong guess would invoice the wrong business.
 *
 * Asks the company's own permissions, not the membership's role: what a role
 * higher up allows counts in the companies below it too, as Spree counts it.
 */
export function soleBuyingCompany<
  T extends Pick<
    Company,
    "id" | "status" | "permissions" | "awaiting_email_confirmation"
  >,
>(memberships: { company: T }[]): T | null {
  const candidates = memberships.filter(
    ({ company }) =>
      company.status === "active" &&
      !company.awaiting_email_confirmation &&
      can(company, "write_company_carts"),
  );
  return candidates.length === 1 ? candidates[0].company : null;
}

/** The companies a customer belongs to that can't trade, by id. */
export function blockedCompanyIds(
  memberships: { company: Pick<Company, "id" | "status"> }[],
): string[] {
  return memberships
    .filter(({ company }) => company.status !== "active")
    .map(({ company }) => company.id);
}
