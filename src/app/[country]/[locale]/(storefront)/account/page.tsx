"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import {
  AccountField,
  AccountSectionHeader,
  AccountSurface,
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
import {
  ChevronRight,
  CreditCard,
  Mail,
  MapPin,
  ShoppingBag,
  User,
} from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

export default function AccountPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("account");
  const { login, isAuthenticated, loading: authLoading } = useAuth();

  // Get redirect URL from query params (e.g., from checkout)
  const redirectUrl = resolveAccountRedirect(
    searchParams.get("redirect"),
    basePath,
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
      // Redirect to the specified URL or stay on account page
      if (redirectUrl) {
        router.push(redirectUrl);
      }
    } else {
      setError(result.error || t("invalidCredentials"));
    }
    setLoading(false);
  };

  // Show loading state while auth is initializing
  if (authLoading) {
    return (
      <section className="mx-auto flex min-h-160 w-full max-w-304 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="w-full max-w-160 animate-pulse space-y-4 border border-border bg-background p-6 motion-reduce:animate-none sm:p-8 lg:p-10">
          <div className="mx-auto h-8 w-1/2 bg-muted" />
          <div className="mx-auto h-4 w-3/4 bg-muted" />
          <div className="h-48 bg-muted" />
        </div>
      </section>
    );
  }

  // Show login form if not authenticated
  if (!isAuthenticated) {
    return (
      <AuthShell
        title={t("signIn")}
        supportingContent={
          <p>
            {t("dontHaveAccount")}{" "}
            <Link
              href={
                redirectUrl
                  ? `${basePath}/account/register?redirect=${encodeURIComponent(redirectUrl)}`
                  : `${basePath}/account/register`
              }
              className={accountInlineLinkClassName}
            >
              {t("signUp")}
            </Link>
          </p>
        }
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
            disabled={loading}
            placeholder="you@example.com"
            label={t("email")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
            leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
          />

          <div className="space-y-2">
            <PasswordField
              id="password"
              name="current-password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              placeholder="••••••••"
              label={t("password")}
            />
            <div className="flex justify-end">
              <Link
                href={`${basePath}/account/forgot-password`}
                className={accountInlineLinkClassName}
              >
                {t("forgotPassword")}
              </Link>
            </div>
          </div>

          <AuthSubmitButton disabled={loading}>
            {loading ? t("signingIn") : t("signIn")}
          </AuthSubmitButton>
        </form>
      </AuthShell>
    );
  }

  const sections = [
    {
      href: "/account/orders",
      title: t("orderHistory"),
      description: t("orderHistoryDescription"),
      icon: ShoppingBag,
    },
    {
      href: "/account/addresses",
      title: t("addresses"),
      description: t("addressesDescription"),
      icon: MapPin,
    },
    {
      href: "/account/credit-cards",
      title: t("paymentMethods"),
      description: t("paymentMethodsDescription"),
      icon: CreditCard,
    },
    {
      href: "/account/profile",
      title: t("profile"),
      description: t("profileDescription"),
      icon: User,
    },
  ];

  // Show account dashboard if authenticated
  return (
    <AccountShell>
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader as="h1" title={t("accountOverview")} />
        </AccountSurface>

        <div className="grid gap-5 lg:grid-cols-2">
          {sections.map((section) => (
            <Link
              key={section.href}
              href={`${basePath}${section.href}`}
              className="group flex items-start gap-4 border border-border bg-background p-5 text-foreground transition-colors hover:border-foreground focus-visible:border-foreground focus-visible:outline-none sm:p-7"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-foreground">
                <section.icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-light tracking-tight text-foreground">
                  {section.title}
                </h2>
                <p className="mt-2 text-body font-light text-muted-foreground">
                  {section.description}
                </p>
              </div>
              <ChevronRight
                aria-hidden="true"
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
              />
            </Link>
          ))}
        </div>
      </div>
    </AccountShell>
  );
}
