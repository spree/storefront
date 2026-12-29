"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AccountField,
  AccountMessage,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { PasswordField } from "@/components/account/PasswordField";
import { Lock, Mail } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { safeRedirectPath } from "@/lib/utils/path";

interface WholesaleSignInWallProps {
  basePath: string;
  storefrontAccess?: string;
}

/**
 * Landing shown to guests hitting the gated portal. Signs the buyer in through
 * the shared login flow; on success the server layout re-renders and the gate
 * re-evaluates. `?redirect=` returns the buyer to the page they were heading
 * for (defaults to the portal home).
 */
export function WholesaleSignInWall({
  basePath,
  storefrontAccess,
}: WholesaleSignInWallProps) {
  const t = useTranslations("wholesale");
  const ta = useTranslations("account");
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const wholesaleBase = `${basePath}/wholesale`;
  const redirectUrl = safeRedirectPath(
    searchParams.get("redirect"),
    wholesaleBase,
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const result = await login(email, password);
    if (result.success) {
      router.push(redirectUrl);
      router.refresh();
    } else {
      setError(result.error ?? ta("invalidCredentials"));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      label={t("badge")}
      title={t("signInWall.title")}
      description={t("signInWall.description")}
      supportingContent={
        <p>
          {t("signInWall.noAccount")}{" "}
          <Link
            href={`${wholesaleBase}/apply`}
            className={accountInlineLinkClassName}
          >
            {t("signInWall.applyLink")}
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {storefrontAccess === "login_required" && (
          <AccountMessage>
            <Lock aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
            <p>{t("signInWall.gatedNotice")}</p>
          </AccountMessage>
        )}

        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        <AccountField
          id="wholesale-email"
          type="email"
          spellCheck={false}
          name="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={loading}
          placeholder="you@company.com"
          label={ta("email")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
        />

        <div className="space-y-2">
          <PasswordField
            id="wholesale-password"
            name="current-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={loading}
            placeholder="••••••••"
            label={ta("password")}
          />
          <div className="flex justify-end">
            <Link
              href={`${basePath}/account/forgot-password`}
              className={accountInlineLinkClassName}
            >
              {ta("forgotPassword")}
            </Link>
          </div>
        </div>

        <AuthSubmitButton disabled={loading}>
          {loading ? ta("signingIn") : t("signInWall.submit")}
        </AuthSubmitButton>
      </form>
    </AuthShell>
  );
}
