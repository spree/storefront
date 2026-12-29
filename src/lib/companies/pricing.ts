import type { PricingAccess } from "@spree/sdk";
import { EMAIL_CONFIRMATION_REQUIRED } from "./email-confirmation";

/**
 * Why a shopper sees no prices, as the pages explain it.
 *
 * - `sign_in`: prices are for signed-in customers.
 * - `register`: prices are for active companies, and customers can register one.
 * - `company_only`: the same in a store that takes no registrations.
 * - `confirm_email`: the customer registered a company and has to confirm
 *   their email before it can buy.
 * - `approval`: a company the customer buys for waits for the store's approval.
 * - `other`: a reason this storefront does not know, such as a plugin's.
 */
export type HiddenPriceReason =
  | "sign_in"
  | "register"
  | "company_only"
  | "confirm_email"
  | "approval"
  | "other";

/**
 * Reads the reason from the code Spree sends beside the prices it withholds,
 * or null when it withholds none. A price that is null without a code is
 * missing, not hidden.
 *
 * `register` also reaches a customer whose company was suspended or denied, or
 * whose role can't buy: Spree has one code for all of them. What is said for
 * it has to be true for them as well.
 */
export function hiddenPriceReason(
  access: PricingAccess | null | undefined,
  { companyRegistration }: { companyRegistration: boolean },
): HiddenPriceReason | null {
  switch (access) {
    case null:
    case undefined:
      return null;
    case "login_required":
      return "sign_in";
    case "company_required":
      return companyRegistration ? "register" : "company_only";
    case EMAIL_CONFIRMATION_REQUIRED:
      return "confirm_email";
    case "approval_pending":
      return "approval";
    default:
      return "other";
  }
}
