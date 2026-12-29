"use server";

import { SpreeError } from "@spree/sdk";
import { updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
  type EmailConfirmationProblem,
  emailConfirmationProblem,
} from "@/lib/companies";
import {
  getAccessToken,
  getBuyerIpOptions,
  getClient,
  getLocaleOptions,
  renewSession,
} from "@/lib/spree";
import { noteBlockedCompanies } from "./company-access";

export type EmailConfirmationResult =
  | { success: true }
  | {
      success: false;
      reason: EmailConfirmationProblem;
      /** How long to wait before asking again, when Spree says. */
      retryAfterMinutes?: number;
    };

function refused(error: unknown): EmailConfirmationResult {
  unstable_rethrow(error);
  const reason = emailConfirmationProblem(error);
  if (reason === "error") console.error(error);
  const seconds =
    error instanceof SpreeError ? Number(error.headers?.get("Retry-After")) : 0;
  return {
    success: false,
    reason,
    ...(reason === "too_many" &&
      seconds > 0 && { retryAfterMinutes: Math.ceil(seconds / 60) }),
  };
}

/**
 * Confirms the email address a link was sent to. Call it only when the person
 * presses a button: some mail scanners open links and run the page's scripts.
 *
 * It signs nobody in, and the link may be opened on another device. A customer
 * who is signed in here gets a new session, so the prices their company can
 * now see show at once.
 */
export async function confirmEmail(
  token: string,
): Promise<EmailConfirmationResult> {
  try {
    await getClient().emailConfirmations.confirm(
      token,
      await getBuyerIpOptions(),
    );
  } catch (error) {
    return refused(error);
  }
  if (await getAccessToken()) {
    await renewSession();
    await noteBlockedCompanies();
    updateTag("customer");
    updateTag("cart");
  }
  return { success: true };
}

/**
 * Asks for the confirmation email again. Spree answers the same for every
 * address and sends nothing to one that has nothing to confirm, so success
 * does not mean that an email is on its way.
 */
export async function requestEmailConfirmation(
  email: string,
): Promise<EmailConfirmationResult> {
  try {
    const { locale } = await getLocaleOptions();
    await getClient().emailConfirmations.create(
      { email },
      { ...(await getBuyerIpOptions()), locale },
    );
    return { success: true };
  } catch (error) {
    return refused(error);
  }
}
