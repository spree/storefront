"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { accountInlineLinkClassName } from "@/components/account/AccountUi";
import { AuthShell } from "@/components/account/AuthShell";
import { RegistrationForm } from "@/components/account/RegistrationForm";
import { useAuth } from "@/contexts/AuthContext";
import type { ShopperFields } from "@/lib/custom-fields";
import { resolveAccountRedirect } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

interface RegisterFormProps {
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for. */
  customFields: ShopperFields;
}

export function RegisterForm({ country, customFields }: RegisterFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  // Where to go once signed up: a page in this market that sent the guest
  // here (e.g. a product they tried to save), or the account overview.
  const destination =
    resolveAccountRedirect(searchParams.get("redirect"), basePath) ??
    `${basePath}/account`;
  const t = useTranslations("register");
  const { isAuthenticated, loading: authLoading } = useAuth();

  // Redirect if already authenticated
  // useEffect is needed here to prevent rendering issues.
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push(destination);
    }
  }, [authLoading, isAuthenticated, router, destination]);
  if (authLoading || isAuthenticated) {
    return null;
  }

  return (
    <AuthShell
      title={t("createAccount")}
      supportingContent={
        <p>
          {t("alreadyHaveAccount")}{" "}
          <Link
            href={`${basePath}/account`}
            className={accountInlineLinkClassName}
          >
            {t("signIn")}
          </Link>
        </p>
      }
    >
      <RegistrationForm
        country={country}
        customFields={customFields}
        onRegistered={() => router.push(destination)}
      />
    </AuthShell>
  );
}
