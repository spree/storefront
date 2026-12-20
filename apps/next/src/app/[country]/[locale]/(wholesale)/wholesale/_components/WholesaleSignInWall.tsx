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
  accountEyebrowClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import { AuthMessage, AuthSubmitButton } from "@/components/account/AuthShell";
import { PasswordField } from "@/components/account/PasswordField";
import { Building2, Lock, Mail } from "@/components/ui/icons";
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
    <section className="mx-auto grid w-full max-w-304 gap-10 px-4 py-8 sm:px-6 sm:py-12 lg:min-h-160 lg:grid-cols-2 lg:items-center lg:gap-16">
      <div>
        <p
          className={`${accountEyebrowClassName} inline-flex items-center gap-2`}
        >
          <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
          {t("badge")}
        </p>
        <h1 className="mt-4 text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
          {t("signInWall.title")}
        </h1>
        <p className="mt-4 max-w-md text-body font-light text-muted-foreground">
          {t("signInWall.description")}
        </p>
        {storefrontAccess === "login_required" && (
          <AccountMessage className="mt-6 max-w-md">
            <Lock aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
            <p>{t("signInWall.gatedNotice")}</p>
          </AccountMessage>
        )}
        <p className="mt-8 text-body font-light text-muted-foreground">
          {t("signInWall.noAccount")}{" "}
          <Link
            href={`${wholesaleBase}/apply`}
            className={accountInlineLinkClassName}
          >
            {t("signInWall.applyLink")}
          </Link>
        </p>
      </div>

      <div className="w-full rounded-none border border-border bg-background p-6 text-foreground sm:p-10 lg:p-12">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {t("signInWall.formTitle")}
        </h2>
        <p className="mt-2 text-body font-light text-muted-foreground">
          {t("signInWall.formDescription")}
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          {error && <AuthMessage tone="error">{error}</AuthMessage>}

          <AccountField
            id="wholesale-email"
            type="email"
            spellCheck={false}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@company.com"
            label={ta("email")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
            leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
          />

          <PasswordField
            id="wholesale-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="••••••••"
            label={ta("password")}
          />

          <AuthSubmitButton disabled={loading}>
            {loading ? ta("signingIn") : t("signInWall.submit")}
          </AuthSubmitButton>
        </form>

        <p className="mt-6 text-center text-body font-light">
          <Link
            href={`${basePath}/account/forgot-password`}
            className={accountInlineLinkClassName}
          >
            {ta("forgotPassword")}
          </Link>
        </p>
      </div>
    </section>
  );
}
