"use client";

import type { CompanyRole } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import {
  AccountField,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icons";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { leastPrivilegedRole, roleLabel } from "@/lib/companies";
import { inviteCompanyMember } from "@/lib/data/companies";
import { ResendConfirmation } from "./ResendConfirmation";
import { useCompanyAction } from "./useCompanyAction";

interface InviteMemberProps {
  companyId: string;
  /** The roles the customer may give. */
  roles: CompanyRole[];
}

/** Invites someone by email, with the role they will have once they accept. */
export function InviteMember({ companyId, roles }: InviteMemberProps) {
  const t = useTranslations("company");
  const [email, setEmail] = useState("");
  const [pickedRoleId, setPickedRoleId] = useState<string | null>(null);
  // The roles can change while the page is open, and take the picked one away.
  const roleId =
    roles.find(({ id }) => id === pickedRoleId)?.id ??
    leastPrivilegedRole(roles)?.id ??
    "";
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const { pending, run } = useCompanyAction();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setUnconfirmed(false);
    const invited = email.trim();
    run(() => inviteCompanyMember(companyId, { email: invited, roleId }), {
      onSuccess: () => {
        setEmail("");
        toast.success(t("invited", { email: invited }));
      },
      onRefused: (message, reason) => {
        setError(message);
        setUnconfirmed(reason === "email_unconfirmed");
      },
    });
  };

  return (
    <AccountSurface>
      <AccountSectionHeader
        title={t("inviteTitle")}
        description={t("inviteDescription")}
      />
      <form
        onSubmit={handleSubmit}
        className="mt-6 grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
      >
        <AccountField
          type="email"
          id="invite-email"
          autoComplete="off"
          inputMode="email"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setError(null);
          }}
          disabled={pending}
          label={t("email")}
          error={error}
          leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
        />
        <div>
          <label
            htmlFor="invite-role"
            className="mb-2 block text-sm font-normal text-foreground"
          >
            {t("role")}
          </label>
          <NativeSelect
            id="invite-role"
            className="w-full"
            value={roleId}
            onChange={(event) => {
              setPickedRoleId(event.target.value);
              setError(null);
            }}
            disabled={pending}
          >
            {roles.map((role) => (
              <NativeSelectOption key={role.id} value={role.id}>
                {roleLabel(role)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <Button
          type="submit"
          disabled={pending}
          className="sm:mt-7"
          data-agent-confirm={t("inviteTitle")}
        >
          {pending ? t("inviting") : t("invite")}
        </Button>
      </form>
      {unconfirmed && (
        <div className="mt-5">
          <ResendConfirmation />
        </div>
      )}
    </AccountSurface>
  );
}
