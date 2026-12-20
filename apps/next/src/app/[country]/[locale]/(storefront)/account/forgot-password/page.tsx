"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthStatus,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icons";
import { requestPasswordReset } from "@/lib/data/customer";
import { extractBasePath } from "@/lib/utils/path";

export default function ForgotPasswordPage() {
  const t = useTranslations("forgotPassword");
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const origin = window.location.origin;
      const redirectUrl = `${origin}${basePath}/account/reset-password`;
      const result = await requestPasswordReset(email, redirectUrl);
      if (result?.message) {
        setSubmitted(true);
      } else {
        setError(t("genericError"));
      }
    } catch {
      setError(t("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const backToSignIn = (
    <Link href={`${basePath}/account`} className={accountInlineLinkClassName}>
      {t("backToSignIn")}
    </Link>
  );

  if (submitted) {
    return (
      <AuthShell title={t("checkYourEmail")} supportingContent={backToSignIn}>
        <AuthStatus
          tone="success"
          description={
            <>
              <p>
                {t.rich("resetEmailSent", {
                  email,
                  strong: (chunks) => (
                    <strong className="font-normal text-foreground">
                      {chunks}
                    </strong>
                  ),
                })}
              </p>
              <p className="mt-3">{t("linkExpiry")}</p>
            </>
          }
        >
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              setSubmitted(false);
              setEmail("");
            }}
          >
            {t("tryDifferentEmail")}
          </Button>
        </AuthStatus>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("title")}
      description={t("description")}
      supportingContent={backToSignIn}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        <AccountField
          type="email"
          spellCheck={false}
          id="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={submitting}
          placeholder="you@example.com"
          label={t("email")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
        />

        <AuthSubmitButton disabled={submitting}>
          {submitting ? t("sending") : t("sendResetLink")}
        </AuthSubmitButton>
      </form>
    </AuthShell>
  );
}
