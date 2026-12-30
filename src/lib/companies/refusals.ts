import { EMAIL_CONFIRMATION_REQUIRED } from "./email-confirmation";

/**
 * Why Spree did not do what was asked of a company.
 *
 * - `signed_out`: the session ended.
 * - `forbidden`: the customer's role does not allow it, or no longer does.
 * - `not_found`: it is gone, or the customer no longer belongs to the company.
 * - `invalid`: a rule refused it, and Spree's message says which.
 * - `registration_closed`: the store does not let customers register companies.
 * - `email_unconfirmed`: the customer registered the company and has to confirm
 *   their email first.
 * - `too_many`: asked too often in a short time.
 * - `error`: anything else, such as a failed connection.
 */
export type CompanyRefusal =
  | "signed_out"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "registration_closed"
  | "email_unconfirmed"
  | "too_many"
  | "error";

const REFUSALS: Record<number, CompanyRefusal> = {
  401: "signed_out",
  403: "forbidden",
  404: "not_found",
  422: "invalid",
  429: "too_many",
};

/** Reads the refusal from what the SDK threw. */
export function companyRefusal(error: unknown): CompanyRefusal {
  if (!error || typeof error !== "object") return "error";
  // A 403 that is about the store, not about the customer's role.
  if ("code" in error && error.code === "company_registration_disabled") {
    return "registration_closed";
  }
  if ("code" in error && error.code === EMAIL_CONFIRMATION_REQUIRED) {
    return "email_unconfirmed";
  }
  const status = "status" in error ? Number(error.status) : 0;
  return REFUSALS[status] ?? "error";
}
