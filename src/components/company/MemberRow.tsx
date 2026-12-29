"use client";

import type { CompanyMembership, CompanyRole } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { AccountPill } from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { type MemberActions, roleLabel } from "@/lib/companies";
import {
  changeCompanyMemberRole,
  removeCompanyMember,
} from "@/lib/data/companies";
import { cn } from "@/lib/utils";
import { ConfirmButton } from "./ConfirmButton";
import { useCompanyAction } from "./useCompanyAction";

interface MemberRowProps {
  member: CompanyMembership;
  /** The roles the customer may give. */
  roles: CompanyRole[];
  actions: MemberActions;
  /** Whether this is the customer themself, who leaves from the overview. */
  isSelf: boolean;
}

export function MemberRow({ member, roles, actions, isSelf }: MemberRowProps) {
  const t = useTranslations("company");
  const [pickedRoleId, setPickedRoleId] = useState(member.role_id);
  const { pending, run } = useCompanyAction();
  const email = member.email ?? t("unknownMember");
  // Their own role is always listed, or the picker would show another one.
  const choices = roles.some((role) => role.id === member.role_id)
    ? roles
    : [member.role, ...roles];
  // The roles can change while the page is open, and take the picked one away.
  const roleId = choices.some(({ id }) => id === pickedRoleId)
    ? pickedRoleId
    : member.role_id;
  const canChange = actions.changeRole && choices.length > 1;

  return (
    <li className="flex flex-col gap-4 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <div className="min-w-0">
          {member.full_name && (
            <p className="text-body font-light break-words text-foreground">
              {member.full_name}
            </p>
          )}
          <p
            className={cn(
              "text-body font-light break-all",
              member.full_name ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {email}
          </p>
        </div>
        {isSelf && <AccountPill>{t("you")}</AccountPill>}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {canChange ? (
          <NativeSelect
            aria-label={t("roleOf", { email })}
            value={roleId}
            onChange={(event) => setPickedRoleId(event.target.value)}
            disabled={pending}
          >
            {choices.map((role) => (
              <NativeSelectOption key={role.id} value={role.id}>
                {roleLabel(role)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <p className="text-body font-light text-muted-foreground">
            {roleLabel(member.role)}
          </p>
        )}

        {canChange && roleId !== member.role_id && (
          <Button
            type="button"
            disabled={pending}
            aria-label={t("saveRoleOf", { email })}
            data-agent-confirm={t("saveRoleOf", { email })}
            onClick={() =>
              run(
                () =>
                  changeCompanyMemberRole(member.company_id, member.id, roleId),
                {
                  onSuccess: () => {
                    toast.success(t("roleChanged", { email }));
                  },
                },
              )
            }
          >
            {pending ? t("savingRole") : t("saveRole")}
          </Button>
        )}

        {actions.remove && !isSelf && (
          <ConfirmButton
            label={t("removeMemberNamed", { email })}
            title={t("removeTitle", { email })}
            description={t("removeDescription")}
            confirmLabel={t("remove")}
            disabled={pending}
            onConfirm={() =>
              run(() => removeCompanyMember(member.company_id, member.id), {
                onSuccess: () => {
                  toast.success(t("removed", { email }));
                },
              })
            }
          >
            {t("remove")}
          </ConfirmButton>
        )}
      </div>
    </li>
  );
}
