"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { AuthShellSkeleton } from "@/components/account/AccountSkeletons";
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
import { ConfirmBeforeSignIn } from "@/components/account/ConfirmBeforeSignIn";
import { PasswordField } from "@/components/account/PasswordField";
import { WhenCompanyEntry } from "@/components/account/WhenCompanyEntry";
import { BusinessPrompt } from "@/components/company/BusinessPrompt";
import {
  Building2,
  ChevronRight,
  CreditCard,
  ListPlus,
  Mail,
  MapPin,
  ShoppingBag,
  User,
} from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useStore } from "@/contexts/StoreContext";
import {
  BUSINESS_REGISTRATION_PATH,
  COMPANY_REGISTRATION_PATH,
} from "@/lib/companies";
import type { CompanyEntry } from "@/lib/data/companies";
import { QUICK_ORDER_PATH } from "@/lib/quick-order";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

interface AccountPageContentProps {
  /** What to show about companies, still being asked. */
  companyEntry: Promise<CompanyEntry>;
  /** The store shows its catalog to signed-in customers only. */
  signInRequired?: boolean;
}

export function AccountPageContent({
  companyEntry,
  signInRequired = false,
}: AccountPageContentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("account");
  const tc = useTranslations("common");
  const tco = useTranslations("company");
  const { companyRegistration } = useStore();
  const tq = useTranslations("quickOrder");
  const {
    login,
    refreshUser,
    isAuthenticated,
    loading: authLoading,
  } = useAuth();

  // Get redirect URL from query params (e.g., from checkout)
  const redirectUrl = resolveAccountRedirect(
    searchParams.get("redirect"),
    basePath,
  );

  // The page a visitor came from stays in the document, hidden, and may hold a
  // form with the same fields.
  const id = useId();

  // Someone sent here on their way to registering a company can do it together
  // with the account.
  const signUpHref =
    companyRegistration &&
    redirectUrl === `${basePath}${COMPANY_REGISTRATION_PATH}`
      ? `${basePath}${BUSINESS_REGISTRATION_PATH}`
      : `${basePath}/account/register${redirectUrl ? `?redirect=${encodeURIComponent(redirectUrl)}` : ""}`;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);

  // Someone sent here with a session after all, such as one whose token
  // expired while they browsed, goes on to the page they wanted. The session is
  // renewed first, or that page would send them back; when it can't be, they
  // stay here. Once: should that page still send them back, they stay too.
  const signedInHere = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || !redirectUrl || signedInHere.current) return;
    signedInHere.current = true;
    let state: "renewing" | "sent" | "left" = "renewing";
    void refreshUser().then((isSignedIn) => {
      if (state === "left" || !isSignedIn) return;
      state = "sent";
      router.replace(redirectUrl);
    });
    return () => {
      if (state === "sent") return;
      state = "left";
      signedInHere.current = false;
    };
  }, [isAuthenticated, redirectUrl, refreshUser, router]);

  // Next.js keeps this page's state while another page shows, and runs this
  // cleanup when it hides it. The next visit starts over.
  useEffect(
    () => () => {
      signedInHere.current = false;
    },
    [],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    signedInHere.current = true;
    setError(null);
    setUnconfirmed(null);
    setLoading(true);

    const result = await login(email, password);
    if (result.success) {
      // Redirect to the specified URL or stay on account page
      if (redirectUrl) {
        router.push(redirectUrl);
      }
    } else {
      signedInHere.current = false;
      if (result.confirmEmail) {
        setUnconfirmed(email);
      } else {
        setError(result.error || t("invalidCredentials"));
      }
    }
    setLoading(false);
  };

  // Show loading state while auth is initializing
  if (authLoading) {
    return <AuthShellSkeleton label={tc("loading")} />;
  }

  // Show login form if not authenticated
  if (!isAuthenticated) {
    return (
      <AuthShell
        title={t("signIn")}
        description={signInRequired ? t("signInRequired") : undefined}
        supportingContent={
          <div className="space-y-2">
            <p>
              {t("dontHaveAccount")}{" "}
              <Link href={signUpHref} className={accountInlineLinkClassName}>
                {t("signUp")}
              </Link>
            </p>
            {companyRegistration && <BusinessPrompt basePath={basePath} />}
          </div>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && <AuthMessage tone="error">{error}</AuthMessage>}
          {unconfirmed && <ConfirmBeforeSignIn email={unconfirmed} />}

          <AccountField
            type="email"
            spellCheck={false}
            id={`${id}-email`}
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
              id={`${id}-password`}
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
    <AccountShell companyEntry={companyEntry}>
      <div className="space-y-6">
        <AccountSurface>
          <AccountSectionHeader as="h1" title={t("accountOverview")} />
        </AccountSurface>

        <div className="grid gap-5 lg:grid-cols-2">
          {sections.map((section) => (
            <SectionCard
              key={section.href}
              {...section}
              href={`${basePath}${section.href}`}
            />
          ))}
          <Suspense fallback={null}>
            <WhenCompanyEntry companyEntry={companyEntry} is="member">
              <SectionCard
                href={`${basePath}/account/company`}
                title={tco("title")}
                description={tco("description")}
                icon={Building2}
              />
            </WhenCompanyEntry>
            <WhenCompanyEntry companyEntry={companyEntry} is="buyer">
              <SectionCard
                href={`${basePath}${QUICK_ORDER_PATH}`}
                title={tq("title")}
                description={tq("description")}
                icon={ListPlus}
              />
            </WhenCompanyEntry>
            <WhenCompanyEntry companyEntry={companyEntry} is="register">
              <SectionCard
                href={`${basePath}${COMPANY_REGISTRATION_PATH}`}
                title={tco("register.promptTitle")}
                description={tco("register.promptDescription")}
                icon={Building2}
              />
            </WhenCompanyEntry>
          </Suspense>
        </div>
      </div>
    </AccountShell>
  );
}

interface SectionCardProps {
  href: string;
  title: string;
  description: string;
  icon: typeof User;
}

function SectionCard({
  href,
  title,
  description,
  icon: Icon,
}: SectionCardProps) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-4 border border-border bg-background p-5 text-foreground transition-colors hover:border-foreground focus-visible:border-foreground focus-visible:outline-none sm:p-7"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-foreground">
        <Icon aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-body font-light text-muted-foreground">
          {description}
        </p>
      </div>
      <ChevronRight
        aria-hidden="true"
        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
      />
    </Link>
  );
}
