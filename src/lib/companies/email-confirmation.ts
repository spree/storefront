/** Where the link in Spree's confirmation email leads, without the prefix. */
export const EMAIL_CONFIRMATION_PATH = "/account/confirm-email";

/**
 * What Spree answers when only the customer's own email is in the way: of
 * signing in, or of what a company they registered may do.
 */
export const EMAIL_CONFIRMATION_REQUIRED = "email_confirmation_required";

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
