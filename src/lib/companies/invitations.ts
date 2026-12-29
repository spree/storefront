import type { CompanyInvitation } from "@spree/sdk";
import { companyRefusal } from "./refusals";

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

/**
 * Why an invitation can't be accepted. `invalid` is a token Spree does not
 * know, and `error` a failed request, which says nothing about the invitation.
 */
export type InvitationProblem =
  | "accepted"
  | "expired"
  | "revoked"
  | "invalid"
  | "error";

const PROBLEMS: Record<string, InvitationProblem> = {
  company_invitation_accepted: "accepted",
  company_invitation_expired: "expired",
  company_invitation_revoked: "revoked",
};

/** Reads what is wrong with an invitation from what the SDK threw. */
export function invitationProblem(error: unknown): InvitationProblem {
  if (companyRefusal(error) !== "not_found") return "error";
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  return PROBLEMS[code] ?? "invalid";
}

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
