"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { accountInlineLinkClassName } from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthStatus,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { PasswordField } from "@/components/account/PasswordField";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { resetPassword } from "@/lib/data/customer";
import { announceSessionChanged } from "@/lib/session-broadcast";
import { whileReplacingCart } from "@/lib/utils/cart-lock";
import { extractBasePath } from "@/lib/utils/path";

export default function ResetPasswordPage() {
  const t = useTranslations("resetPassword");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const { refreshUser } = useAuth();

  // No token = invalid link
  if (!token) {
    return (
      <AuthShell title={t("invalidLink")}>
        <AuthStatus tone="error" description={t("invalidLinkDescription")}>
          <Link
            href={`${basePath}/account/forgot-password`}
            className={accountInlineLinkClassName}
          >
            {t("requestNewLink")}
          </Link>
        </AuthStatus>
      </AuthShell>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== passwordConfirmation) {
      setError(t("passwordsDontMatch"));
      return;
    }

    if (password.length < 6) {
      setError(t("passwordTooShort"));
      return;
    }

    setSubmitting(true);

    try {
      const result = await whileReplacingCart(() =>
        resetPassword(token, password, passwordConfirmation),
      );
      if (result.success) {
        // The reset signs the shopper in: other tabs drop what they cached.
        announceSessionChanged();
        // This tab's AuthProvider still holds the guest; the action's cookie
        // writes already cleared this tab's client router cache.
        void refreshUser();
        setSuccess(true);
      } else {
        setError(result.error || t("linkExpired"));
      }
    } catch {
      setError(t("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <AuthShell title={t("success")}>
        <AuthStatus tone="success" description={t("successDescription")}>
          <Button className="w-full" asChild>
            <Link href={`${basePath}/account`}>{t("signIn")}</Link>
          </Button>
        </AuthStatus>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t("title")}
      description={t("description")}
      supportingContent={
        <Link
          href={`${basePath}/account`}
          className={accountInlineLinkClassName}
        >
          {t("backToSignIn")}
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        <PasswordField
          id="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          disabled={submitting}
          placeholder="••••••••"
          label={t("newPassword")}
        />

        <PasswordField
          id="passwordConfirmation"
          autoComplete="new-password"
          value={passwordConfirmation}
          onChange={(e) => setPasswordConfirmation(e.target.value)}
          required
          minLength={6}
          disabled={submitting}
          placeholder="••••••••"
          label={t("confirmPassword")}
        />

        <AuthSubmitButton disabled={submitting}>
          {submitting ? t("resetting") : t("resetPassword")}
        </AuthSubmitButton>
      </form>
    </AuthShell>
  );
}
