"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { accountInlineLinkClassName } from "@/components/account/AccountUi";
import { AuthShell } from "@/components/account/AuthShell";
import { RegistrationForm } from "@/components/account/RegistrationForm";
import { useAuth } from "@/contexts/AuthContext";
import { COMPANY_REGISTRATION_PATH } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  buildAccountLoginHref,
  resolveAccountRedirect,
} from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

interface RegisterFormProps {
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for. */
  customFields: ShopperFields;
  /** Whether customers can register a company in this store. */
  companyRegistration: boolean;
}

export function RegisterForm({
  country,
  customFields,
  companyRegistration,
}: RegisterFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  // Where to go once signed up: a page in this market that sent the guest
  // here (e.g. a product they tried to save), or the account overview.
  const destination =
    resolveAccountRedirect(searchParams.get("redirect"), basePath) ??
    `${basePath}/account`;
  // A company is registered by a customer, so a business buyer signs up first.
  const companyDestination = `${basePath}${COMPANY_REGISTRATION_PATH}`;
  const companyNext = destination === companyDestination;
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
        <div className="space-y-2">
          <p>
            {t("alreadyHaveAccount")}{" "}
            <Link
              href={buildAccountLoginHref(basePath, destination)}
              className={accountInlineLinkClassName}
            >
              {t("signIn")}
            </Link>
          </p>
          {companyRegistration &&
            (companyNext ? (
              <p>{t("companyNext")}</p>
            ) : (
              <p>
                {t("companyPrompt")}{" "}
                <Link
                  href={`${basePath}/account/register?redirect=${encodeURIComponent(companyDestination)}`}
                  className={accountInlineLinkClassName}
                >
                  {t("companyPromptLink")}
                </Link>
              </p>
            ))}
        </div>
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
