import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CompanyFrame } from "@/components/company/CompanyFrame";
import { CompanyProblem } from "@/components/company/CompanyProblem";
import { InviteMember } from "@/components/company/InviteMember";
import { MemberRow } from "@/components/company/MemberRow";
import { PendingInvitation } from "@/components/company/PendingInvitation";
import { routeParams } from "@/i18n/route-params";
import { can, memberActions } from "@/lib/companies";
import {
  getCompanyInvitations,
  getCompanyMembers,
  getCompanyStanding,
  getGrantableRoles,
} from "@/lib/data/companies";

interface CompanyMembersPageProps {
  params: Promise<{ country: string; locale: string; companyId: string }>;
}

export default async function CompanyMembersPage({
  params,
}: CompanyMembersPageProps) {
  await connection();
  const { country, locale, companyId } = routeParams(await params);
  // Asked for together: Spree refuses what the customer's role does not allow.
  const [t, standing, members, invitations, grantable] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "company" }),
    getCompanyStanding(),
    getCompanyMembers(companyId),
    getCompanyInvitations(companyId),
    getGrantableRoles(companyId),
  ]);
  const roles = grantable.success ? grantable.data : [];

  return (
    <CompanyFrame
      standing={standing}
      companyId={companyId}
      section="members"
      basePath={`/${country}/${locale}`}
      locale={locale}
    >
      {(company, { memberships }) => {
        if (!members.success) {
          return <CompanyProblem reason={members.reason} locale={locale} />;
        }
        const canManage = can(company, "write_company_members");
        const ownIds = new Set(memberships.map(({ id }) => id));

        return (
          <>
            <AccountSurface>
              <AccountSectionHeader
                as="h1"
                title={t("sections.members")}
                description={t("membersDescription", { company: company.name })}
              />
              <ul className="mt-6">
                {members.data.map((member) => (
                  <MemberRow
                    // A changed role starts the row's picker over.
                    key={`${member.id}-${member.role_id}`}
                    member={member}
                    roles={roles}
                    actions={memberActions(company, member)}
                    isSelf={ownIds.has(member.id)}
                  />
                ))}
              </ul>
            </AccountSurface>

            {canManage && roles.length > 0 && (
              <InviteMember companyId={company.id} roles={roles} />
            )}
            {canManage && !grantable.success && (
              <AccountSurface>
                <p role="alert" className="text-body font-light">
                  {t("rolesUnavailable")}
                </p>
              </AccountSurface>
            )}

            <AccountSurface>
              <AccountSectionHeader
                title={t("pendingInvitations")}
                description={t("pendingInvitationsDescription")}
              />
              {invitations.success && invitations.data.length > 0 ? (
                <ul className="mt-6">
                  {invitations.data.map((invitation) => (
                    <PendingInvitation
                      key={invitation.id}
                      invitation={invitation}
                      canRevoke={canManage}
                    />
                  ))}
                </ul>
              ) : (
                <p className="mt-6 text-body font-light text-muted-foreground">
                  {invitations.success
                    ? t("noInvitations")
                    : t("invitationsUnavailable")}
                </p>
              )}
            </AccountSurface>
          </>
        );
      }}
    </CompanyFrame>
  );
}
