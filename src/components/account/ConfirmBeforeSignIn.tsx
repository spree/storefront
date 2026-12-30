"use client";

import { useTranslations } from "next-intl";
import { AuthMessage } from "@/components/account/AuthShell";
import { ResendConfirmation } from "@/components/company/ResendConfirmation";

/** Why the right password did not sign someone in, and how to go on. */
export function ConfirmBeforeSignIn({ email }: { email: string }) {
  const t = useTranslations("emailConfirmation");
  return (
    <div className="space-y-4">
      <AuthMessage tone="error">{t("signInRefused", { email })}</AuthMessage>
      <ResendConfirmation key={email} email={email} />
    </div>
  );
}
