import type { CompanyInvitation } from "@spree/sdk";

/** Where the link in Spree's invitation email leads, without the prefix. */
export const COMPANY_INVITATION_PATH = "/account/company-invitation";

/**
 * What the invitation page offers.
 *
 * - `join`: signed in as the person invited, who only has to accept.
 * - `wrong_account`: signed in with another email. Spree refuses to give the
 *   invitation to anyone but the person it names.
 * - `identify`: not signed in, so they register or sign in first.
 */
export type InvitationStep = "join" | "wrong_account" | "identify";

const normalized = (email: string): string => email.trim().toLowerCase();

export function invitationStep(
  invitation: Pick<CompanyInvitation, "email">,
  customer: { email: string } | null,
): InvitationStep {
  if (!customer) return "identify";
  return normalized(customer.email) === normalized(invitation.email)
    ? "join"
    : "wrong_account";
}
