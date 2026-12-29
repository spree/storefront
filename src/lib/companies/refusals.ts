/**
 * Why Spree did not do what was asked of a company.
 *
 * - `signed_out`: the session ended.
 * - `forbidden`: the customer's role does not allow it, or no longer does.
 * - `not_found`: it is gone, or the customer no longer belongs to the company.
 * - `invalid`: a rule refused it, and Spree's message says which.
 * - `error`: anything else, such as a failed connection.
 */
export type CompanyRefusal =
  | "signed_out"
  | "forbidden"
  | "not_found"
  | "invalid"
  | "error";

const REFUSALS: Record<number, CompanyRefusal> = {
  401: "signed_out",
  403: "forbidden",
  404: "not_found",
  422: "invalid",
};

/** Reads the refusal from what the SDK threw. */
export function companyRefusal(error: unknown): CompanyRefusal {
  const status =
    error && typeof error === "object" && "status" in error
      ? Number(error.status)
      : 0;
  return REFUSALS[status] ?? "error";
}
