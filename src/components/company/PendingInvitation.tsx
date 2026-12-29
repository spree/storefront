"use client";

import type { CompanyInvitation } from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { roleLabel } from "@/lib/companies";
import { revokeCompanyInvitation } from "@/lib/data/companies";
import { formatDate } from "@/lib/utils/format";
import { ConfirmButton } from "./ConfirmButton";
import { useCompanyAction } from "./useCompanyAction";

interface PendingInvitationProps {
  invitation: CompanyInvitation;
  canRevoke: boolean;
}

export function PendingInvitation({
  invitation,
  canRevoke,
}: PendingInvitationProps) {
  const t = useTranslations("company");
  const locale = useLocale();
  const { pending, run } = useCompanyAction();
  const { email } = invitation;

  return (
    <li className="flex flex-col items-start gap-4 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-body font-light break-all text-foreground">
          {email}
        </p>
        <p className="mt-1 text-body font-light text-muted-foreground">
          {invitation.expires_at
            ? t("invitedAsUntil", {
                role: roleLabel(invitation.role),
                date: formatDate(invitation.expires_at, "", locale),
              })
            : roleLabel(invitation.role)}
        </p>
      </div>
      {canRevoke && (
        <ConfirmButton
          label={t("revokeNamed", { email })}
          title={t("revokeTitle", { email })}
          description={t("revokeDescription")}
          confirmLabel={t("revoke")}
          disabled={pending}
          onConfirm={() =>
            run(
              () =>
                revokeCompanyInvitation(invitation.company_id, invitation.id),
              {
                onSuccess: () => {
                  toast.success(t("revoked", { email }));
                },
              },
            )
          }
        >
          {t("revoke")}
        </ConfirmButton>
      )}
    </li>
  );
}
