import type { Company, CompanyMembership, Customer } from "@spree/sdk";
import { grants } from "./permissions";

/** Where the link in Spree's confirmation email leads, without the prefix. */
export const EMAIL_CONFIRMATION_PATH = "/account/confirm-email";

/** What Spree answers when only the customer's own email is in the way. */
export const EMAIL_CONFIRMATION_REQUIRED = "email_confirmation_required";

/**
 * Whether a customer may still have to confirm their email before a company
 * can trade. A company a customer registers waits for that, in a store that
 * asks for it.
 *
 * Spree says so for certain only where prices are for companies
 * (`pricing_access`). Elsewhere neither the company nor the store tells, so
 * this is a guess from what registering leaves behind: a company at the top of
 * its tree, that waits, managed by a customer whose email is not confirmed.
 * Word what is shown for it as a possibility. An active company that waits
 * can't be told from one that trades, except by the page that registered it.
 */
export function mayAwaitEmailConfirmation(
  customer: Pick<Customer, "email_confirmed">,
  {
    company,
    role,
  }: Pick<CompanyMembership, "role"> & {
    company: Pick<Company, "parent_id" | "status">;
  },
  { justRegistered = false }: { justRegistered?: boolean } = {},
): boolean {
  return (
    !customer.email_confirmed &&
    company.parent_id === null &&
    grants(role.permissions, "write_company_members") &&
    (company.status === "pending" ||
      (justRegistered && company.status === "active"))
  );
}

/**
 * Why confirming an email, or asking for the link again, failed.
 *
 * - `invalid`: the link was used, has expired or belongs to another address.
 * - `too_many`: asked too often.
 * - `error`: anything else, such as a failed connection.
 */
export type EmailConfirmationProblem = "invalid" | "too_many" | "error";

export function emailConfirmationProblem(
  error: unknown,
): EmailConfirmationProblem {
  if (!error || typeof error !== "object") return "error";
  if ("code" in error && error.code === "email_confirmation_token_invalid") {
    return "invalid";
  }
  return "status" in error && error.status === 429 ? "too_many" : "error";
}
